// Check for updates, and install them. Releases come from the project's own GitHub page only,
// and a download is used only if its SHA-256 matches the list published with the release.
use crate::{flog, os, HELPER_DIR};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{fs, io::{Read, Write}, path::{Path, PathBuf}, sync::{Mutex, OnceLock}, time::Duration};

const LATEST: &str = "https://api.github.com/repos/RI-Music/Ri-Music/releases/latest";
const FILES: &str = "https://github.com/RI-Music/Ri-Music/releases/download/";
pub const PAGE: &str = "https://github.com/RI-Music/Ri-Music/releases/latest";

/// How this copy of the app was installed, which decides what is downloaded and how it is put in place.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { Tar, AppImage, Deb, Rpm, Arch, WinSetup, WinZip, Other }

impl Kind {
    /// "self": installs by itself. "password": the system asks for the password. "manual": download page.
    fn how(self) -> &'static str { match self { Kind::Deb | Kind::Rpm | Kind::Arch => "password", Kind::Other => "manual", _ => "self" } }
    fn wants(self, name: &str) -> bool {
        match self {
            Kind::Tar => name.ends_with("-linux-x86_64.tar.gz"), Kind::AppImage => name.ends_with("-x86_64.AppImage"),
            Kind::Deb => name.ends_with("_amd64.deb"), Kind::Rpm => name.ends_with(".x86_64.rpm"), Kind::Arch => name.ends_with("-x86_64.pkg.tar.zst"),
            Kind::WinSetup => name.ends_with("-setup.exe"), Kind::WinZip => name.ends_with("-windows-x64.zip"), Kind::Other => false,
        }
    }
}

// where the program was when it started: after an update the old file is renamed, and asking again would give that name
static EXE: OnceLock<PathBuf> = OnceLock::new();
fn exe() -> &'static Path { EXE.get_or_init(|| std::env::current_exe().unwrap_or_default()) }
fn dir() -> &'static Path { exe().parent().unwrap_or(Path::new(".")) }
fn appimage() -> Option<PathBuf> { std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p| cfg!(target_os = "linux") && p.is_file()) }

fn kind() -> Kind {
    if cfg!(windows) {
        return if dir().join("uninstall.exe").is_file() { Kind::WinSetup } else if dir().join("yt-dlp.exe").is_file() && dir().join("NOTICE").is_file() { Kind::WinZip } else { Kind::Other };
    }
    if appimage().is_some() { return Kind::AppImage; }
    if exe().starts_with("/usr") {
        let owns = |tool: &str, arg: &str| os::cmd(tool).arg(arg).arg(exe()).output().map(|o| o.status.success()).unwrap_or(false);
        return if owns("dpkg", "-S") { Kind::Deb } else if owns("rpm", "-qf") { Kind::Rpm } else if owns("pacman", "-Qo") { Kind::Arch } else { Kind::Other };
    }
    // the unpacked .tar.gz. Anything else (a copy built from source) is left alone
    if dir().join("ri-music.sh").is_file() { Kind::Tar } else { Kind::Other }
}

fn numbers(v: &str) -> Vec<u64> { v.trim().trim_start_matches('v').split(['.', '-', '+']).map_while(|x| x.parse().ok()).collect() }
/// Is `latest` a later version than `current`?
pub fn newer(latest: &str, current: &str) -> bool {
    let (mut a, mut b) = (numbers(latest), numbers(current));
    if a.is_empty() || b.is_empty() { return false; }
    let n = a.len().max(b.len()); a.resize(n, 0); b.resize(n, 0); a > b
}
/// The line for `name` in a SHA256SUMS file.
pub fn sum_for<'a>(sums: &'a str, name: &str) -> Option<&'a str> {
    sums.lines().filter_map(|l| l.split_once(char::is_whitespace)).find(|(_, n)| n.trim().trim_start_matches('*') == name).map(|(h, _)| h).filter(|h| h.len() == 64)
}

fn agent() -> ureq::Agent { ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(10)).timeout_read(Duration::from_secs(30)).user_agent("RI-Music-updater").build() }

struct Release { version: String, assets: Vec<(String, String)> }
fn latest() -> Result<Release, String> {
    let v: Value = agent().get(LATEST).set("Accept", "application/vnd.github+json").call().map_err(|e| match e {
        ureq::Error::Status(403 | 429, _) => "GitHub is busy. Try again in a while".into(), e => format!("Could not reach GitHub: {e}") })?.into_json().map_err(|e| e.to_string())?;
    let version = v["tag_name"].as_str().ok_or("No release found")?.trim_start_matches('v').to_string();
    let assets = v["assets"].as_array().map(|a| a.iter().filter_map(|x| Some((x["name"].as_str()?.to_string(), x["browser_download_url"].as_str()?.to_string()))).filter(|(n, u)| u.starts_with(FILES) && !n.contains(['/', '\\'])).collect()).unwrap_or_default();
    Ok(Release { version, assets })
}

#[derive(Serialize)]
pub struct Info { current: String, latest: String, newer: bool, how: &'static str, page: &'static str, ready: bool }

static DONE: Mutex<Option<String>> = Mutex::new(None);   // the version already put in place, waiting for a restart
static BUSY: Mutex<()> = Mutex::new(());

pub fn check_now(current: &str) -> Result<Info, String> {
    let r = latest()?; let k = kind();
    let how = if r.assets.iter().any(|(n, _)| k.wants(n)) { k.how() } else { "manual" };
    let ready = crate::lk(&DONE).as_deref() == Some(r.version.as_str());
    Ok(Info { current: current.into(), newer: newer(&r.version, current), latest: r.version, how, page: PAGE, ready })
}

fn download(url: &str, to: &Path, want: &str) -> Result<(), String> {
    let mut from = agent().get(url).call().map_err(|e| format!("Download failed: {e}"))?.into_reader().take(400 << 20);
    let mut f = fs::File::create(to).map_err(|e| e.to_string())?; let mut h = Sha256::new(); let mut buf = vec![0u8; 1 << 16];
    loop { let n = from.read(&mut buf).map_err(|e| format!("Download failed: {e}"))?; if n == 0 { break; } h.update(&buf[..n]); f.write_all(&buf[..n]).map_err(|e| e.to_string())?; }
    f.sync_all().map_err(|e| e.to_string())?;
    let got: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if !got.eq_ignore_ascii_case(want) { let _ = fs::remove_file(to); return Err("The download did not match its checksum, so it was not installed".into()); }
    Ok(())
}

fn run(mut c: std::process::Command, what: &str) -> Result<(), String> {
    let o = c.output().map_err(|e| format!("{what}: {e}"))?;
    if o.status.success() { return Ok(()); }
    if matches!(o.status.code(), Some(126 | 127)) { return Err("The password was not given, so nothing was changed".into()); }
    Err(format!("{what} failed: {}", String::from_utf8_lossy(&o.stderr).trim().lines().last().unwrap_or("")))
}

#[cfg(unix)]
fn executable(p: &Path) -> Result<(), String> { use std::os::unix::fs::PermissionsExt; fs::set_permissions(p, fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string()) }
#[cfg(not(unix))]
fn executable(_: &Path) -> Result<(), String> { Ok(()) }

/// Puts `new` where `old` is. The old file is renamed first (Windows allows that even while it runs) and comes back if anything fails.
fn swap(new: &Path, old: &Path) -> Result<(), String> {
    let kept = old.with_extension(if cfg!(windows) { "old.exe" } else { "old" });
    let _ = fs::remove_file(&kept);
    if old.exists() { fs::rename(old, &kept).map_err(|e| format!("Could not replace {}: {e}", old.display()))?; }
    fs::rename(new, old).or_else(|_| fs::copy(new, old).map(|_| ())).map_err(|e| { let _ = fs::rename(&kept, old); format!("Could not replace {}: {e}", old.display()) })
}

fn install_file(k: Kind, file: &Path, work: &Path) -> Result<(), String> {
    match k {
        Kind::AppImage => { let to = appimage().ok_or("AppImage not found")?; let new = to.with_extension("new"); fs::copy(file, &new).map_err(|e| format!("That folder cannot be written to: {e}"))?; executable(&new)?; swap(&new, &to)?; }
        Kind::Tar | Kind::WinZip => {
            // tar unpacks both (Windows 10 and later ship one that reads .zip)
            let out = work.join("files"); fs::create_dir_all(&out).map_err(|e| e.to_string())?;
            let mut c = os::cmd("tar"); c.arg("-xf").arg(file).arg("-C").arg(&out); run(c, "Unpacking")?;
            let top = fs::read_dir(&out).map_err(|e| e.to_string())?.flatten().map(|e| e.path()).find(|p| p.is_dir()).ok_or("The download was empty")?;
            let program = if cfg!(windows) { "ri-music.exe" } else { "ri-music" };
            let new = dir().join(format!("{program}.new")); fs::copy(top.join(program), &new).map_err(|e| format!("That folder cannot be written to: {e}"))?; executable(&new)?;
            // a program this computer cannot start must not replace one that works
            if k == Kind::Tar {
                if let Ok(o) = os::cmd("ldd").arg(&new).output() {
                    let t = format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr));
                    if t.contains("not found") { let _ = fs::remove_file(&new); return Err("The new version needs libraries this computer does not have. Nothing was changed".into()); }
                }
            }
            swap(&new, &dir().join(program))?;
            for f in fs::read_dir(&top).map_err(|e| e.to_string())?.flatten() {
                let name = f.file_name(); if name == program || !f.path().is_file() { continue; }
                let _ = fs::copy(f.path(), dir().join(name));
            }
        }
        Kind::WinSetup => {
            let kept = exe().with_extension("old.exe"); let _ = fs::remove_file(&kept);
            os::stop_children();
            fs::rename(exe(), &kept).map_err(|e| e.to_string())?;
            let r = setup(file);
            if r.is_err() || !exe().is_file() { let _ = fs::rename(&kept, exe()); return Err(r.err().unwrap_or("Setup did not finish".into())); }
        }
        Kind::Deb | Kind::Rpm | Kind::Arch => {
            let root = os::cmd("id").arg("-u").output().map(|o| o.stdout.starts_with(b"0\n")).unwrap_or(false);
            let has = |p: &str| Path::new(p).exists();
            let args: &[&str] = match k { Kind::Deb => &["apt-get", "install", "-y"], Kind::Arch => &["pacman", "-U", "--noconfirm"], _ if has("/usr/bin/dnf") => &["dnf", "install", "-y"], _ => &["zypper", "--non-interactive", "--no-gpg-checks", "install"] };
            let mut c = os::cmd(if root { args[0] } else { "pkexec" });
            c.args(if root { &args[1..] } else { args }).arg(file);
            run(c, "Installing")?;
        }
        Kind::Other => return Err("This copy cannot update itself".into()),
    }
    Ok(())
}

#[cfg(windows)]
fn setup(file: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    // /D= says which folder, has to come last and takes no quotes
    let s = os::cmd(&file.to_string_lossy()).arg("/S").raw_arg(format!("/D={}", dir().display())).status().map_err(|e| e.to_string())?;
    if s.success() { Ok(()) } else { Err("Setup did not finish".into()) }
}
#[cfg(not(windows))]
fn setup(_: &Path) -> Result<(), String> { Err("Not Windows".into()) }

/// Downloads the latest release and puts it in place. The running app carries on; the new one starts next time.
pub fn install_now(current: &str) -> Result<String, String> {
    let _one = BUSY.try_lock().map_err(|_| "An update is already being installed".to_string())?;
    let r = latest()?;
    if !newer(&r.version, current) { return Err("You already have the newest version".into()); }
    if crate::lk(&DONE).as_deref() == Some(r.version.as_str()) { return Ok(r.version); }
    let k = kind();
    let (name, url) = r.assets.iter().find(|(n, _)| k.wants(n)).ok_or("This release has no file for this computer")?;
    let (_, sums_url) = r.assets.iter().find(|(n, _)| n == "SHA256SUMS").ok_or("This release has no checksum list")?;
    let sums = agent().get(sums_url).call().map_err(|e| format!("Download failed: {e}"))?.into_string().map_err(|e| e.to_string())?;
    let want = sum_for(&sums, name).ok_or("This file is missing from the checksum list")?;
    let work = HELPER_DIR.get().ok_or("No data folder")?.join("update");
    let _ = fs::remove_dir_all(&work); fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    let file = work.join(name);
    let res = download(url, &file, want).and_then(|_| install_file(k, &file, &work));
    let _ = fs::remove_dir_all(&work);
    res.map_err(|e| { flog(&format!("update to {} failed: {e}", r.version)); e })?;
    flog(&format!("update: {} installed ({k:?})", r.version));
    *crate::lk(&DONE) = Some(r.version.clone());
    Ok(r.version)
}

/// Called once at start: remembers where the app is, and removes what the last update left behind.
pub fn tidy() {
    let _ = exe();
    let old = if let Some(a) = appimage() { a.with_extension("old") } else { exe().with_extension(if cfg!(windows) { "old.exe" } else { "old" }) };
    if old.is_file() && matches!(kind(), Kind::Tar | Kind::AppImage | Kind::WinSetup | Kind::WinZip) { let _ = fs::remove_file(old); }
}

/// Starts the new copy. The caller closes this one right after.
pub fn start_again() -> Result<(), String> {
    let program = appimage().unwrap_or_else(|| exe().to_path_buf());
    let mut c = os::cmd(&program.to_string_lossy());
    if let Some(d) = program.parent() { c.current_dir(d); }
    // the old AppImage's own folders must not leak into the new one
    if appimage().is_some() { for k in ["APPDIR", "APPIMAGE", "LD_LIBRARY_PATH", "GST_PLUGIN_PATH", "GST_PLUGIN_SYSTEM_PATH", "GIO_MODULE_DIR"] { c.env_remove(k); } }
    c.spawn().map(|_| ()).map_err(|e| format!("Could not start the new version: {e}"))
}

#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Info, String> {
    let v = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || check_now(&v)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn update_install(app: tauri::AppHandle) -> Result<String, String> {
    let v = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || install_now(&v)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn update_restart(app: tauri::AppHandle) -> Result<(), String> {
    // let go of "only one RI Music at a time" first, or the new copy would just hand over to this one
    if crate::selftest().is_empty() { tauri_plugin_single_instance::destroy(&app); }
    start_again()?; app.exit(0); Ok(())
}

/// RI_SELFTEST=update: pretends to be version RI_UPDATE_AS, updates from the real release page, reports in ri.log and quits.
pub fn selftest_run(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let as_v = std::env::var("RI_UPDATE_AS").unwrap_or_else(|_| "0.0.1".into());
        match check_now(&as_v) {
            Ok(i) => flog(&format!("update test: latest {} newer={} how={} kind={:?}", i.latest, i.newer, i.how, kind())),
            Err(e) => flog(&format!("update test: check failed: {e}")),
        }
        match install_now(&as_v) { Ok(v) => flog(&format!("update test: PASS installed {v}")), Err(e) => flog(&format!("update test: FAIL {e}")) }
        app.exit(0);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn versions() {
        assert!(newer("0.3.1", "0.3.0") && newer("v0.10.0", "0.9.9") && newer("1.0", "0.9.9"));
        assert!(!newer("0.3.0", "0.3.0") && !newer("0.2.9", "0.3.0") && !newer("junk", "0.3.0") && !newer("0.3", "0.3.0"));
    }
    #[test]
    fn checksum_line() {
        let h = "a".repeat(64); let s = format!("{h}  ri-music.tar.gz\nbad  other\n");
        assert_eq!(sum_for(&s, "ri-music.tar.gz"), Some(h.as_str()));
        assert_eq!(sum_for(&s, "other"), None); assert_eq!(sum_for(&s, "ri-music"), None);
    }
}
