// One-click Spotify sync: playlists and liked songs, read over Spotify's own "spclient" web addresses.
// Method learned from Mystify (MIT): sign in with the ID of Spotify's desktop app, so no developer key and no 5-user limit.
// Fallback (idea from SpotAPI): a window with Spotify's web player, where the player's own token is used.
// Spotify does not offer either to other apps, so either can stop working when they change something.
// The librespot session is deliberately not used here: it ends the whole program for free accounts.
use librespot_core::SpotifyId;
use librespot_protocol::{
    collection2v2::{PageRequest, PageResponse},
    extended_metadata::{BatchedEntityRequest, BatchedExtensionResponse, EntityRequest, ExtensionQuery},
    extension_kind::ExtensionKind,
    metadata,
};
use protobuf::Message;
use serde_json::{json, Value};
use std::{collections::HashMap, fs, io::Read, path::PathBuf, time::{Duration, Instant}};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

const CLIENT_ID: &str = "65b708073fc0480ea92a077233ca87bd"; // Spotify's desktop app
const REDIRECT: &str = "http://127.0.0.1:8898/login";
const SCOPES: [&str; 4] = ["playlist-read-private", "playlist-read-collaborative", "user-library-read", "user-read-private"];
const SPCLIENT: &str = "https://spclient.wg.spotify.com";
const COLLECTION_TYPE: &str = "application/vnd.collection-v2.spotify.proto";
const UA: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const TRIES: u32 = 5;

fn progress(app: &tauri::AppHandle, text: String) { let _ = app.emit("sp-sync", text); }

// every request gets 5 attempts; a refusal (401, 403, 404) is final at once
fn attempt(make: impl Fn() -> Result<ureq::Response, ureq::Error>) -> Result<Vec<u8>, String> {
    let mut last = String::new();
    for i in 0..TRIES {
        let mut wait = 1u64 << i;
        match make() {
            Ok(r) => { let mut b = vec![]; match r.into_reader().take(64 << 20).read_to_end(&mut b) { Ok(_) => return Ok(b), Err(e) => last = e.to_string() } }
            Err(ureq::Error::Status(code, r)) => {
                last = format!("Spotify answered {code}");
                if matches!(code, 401 | 403 | 404) { break; }
                if let Some(s) = r.header("retry-after").and_then(|s| s.parse::<u64>().ok()) { wait = s.min(30); }
            }
            Err(e) => last = e.to_string(),
        }
        if i + 1 < TRIES { std::thread::sleep(Duration::from_secs(wait)); }
    }
    Err(last)
}

struct Api { agent: ureq::Agent, token: String, platform: &'static str }
impl Api {
    fn new(token: String, web: bool) -> Self { Api { agent: ureq::AgentBuilder::new().timeout(Duration::from_secs(30)).build(), token, platform: if web { "WebPlayer" } else { "Win32" } } }
    fn req(&self, method: &str, url: &str) -> ureq::Request {
        self.agent.request(method, url).set("Authorization", &format!("Bearer {}", self.token)).set("App-Platform", self.platform).set("User-Agent", UA)
    }
    fn json(&self, url: &str) -> Result<Value, String> {
        let b = attempt(|| self.req("GET", url).set("Accept", "application/json").call())?;
        serde_json::from_slice(&b).map_err(|e| e.to_string())
    }
    fn proto(&self, path: &str, kind: &str, body: &[u8]) -> Result<Vec<u8>, String> {
        attempt(|| self.req("POST", &format!("{SPCLIENT}{path}")).set("Content-Type", kind).set("Accept", kind).send_bytes(body))
    }
}

// account name. The playlist server is asked first (the Liked Songs list names its owner); Spotify's public
// web API answers this shared sign-in ID with "429 too many requests", so it is only the second choice.
const LIKED_LIST: &str = "37i9dQZF1F5p3rmiWPIYgZ";
fn account(api: &Api) -> Result<String, String> {
    let first = api.json(&format!("{SPCLIENT}/playlist/v2/playlist/{LIKED_LIST}?format=json&from=0&length=1"));
    if let Some(n) = first.as_ref().ok().and_then(|v| v["ownerUsername"].as_str()).filter(|n| !n.is_empty()) { return Ok(n.into()); }
    web_me(&api.token).map(|v| v.0).map_err(|e| format!("{}; {e}", first.err().unwrap_or_else(|| "no account name in the playlist answer".into())))
}
// account name and type ("premium" or "free") from the public web API: asked once, never retried
pub fn web_me(token: &str) -> Result<(String, String), String> {
    let api = Api::new(token.into(), false);
    let r = api.req("GET", "https://api.spotify.com/v1/me").set("Accept", "application/json").call().map_err(|e| match e { ureq::Error::Status(c, _) => format!("Spotify answered {c}"), e => e.to_string() })?;
    let v: Value = r.into_json().map_err(|e| e.to_string())?;
    Ok((v["id"].as_str().ok_or("Spotify gave no account name")?.into(), v["product"].as_str().unwrap_or("").into()))
}

fn percent(s: &str) -> String { s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }

// (playlist id, name) of everything in the user's library, folders flattened
fn rootlist(api: &Api, user: &str) -> Result<Vec<String>, String> {
    let (mut ids, mut from) = (vec![], 0usize);
    loop {
        let v = api.json(&format!("{SPCLIENT}/playlist/v2/user/{}/rootlist?format=json&decorate=length,attributes&from={from}&length=200", percent(user)))?;
        let items = v["contents"]["items"].as_array().cloned().unwrap_or_default();
        ids.extend(items.iter().filter_map(|i| i["uri"].as_str()).filter(|u| u.contains(":playlist:")).filter_map(|u| u.rsplit(':').next()).map(String::from));
        from += items.len();
        if items.is_empty() || from as u64 >= v["length"].as_u64().unwrap_or(0) { break; }
    }
    Ok(ids)
}

// a playlist's name and song ids
fn playlist(api: &Api, id: &str) -> Result<(String, Vec<String>), String> {
    let (mut name, mut songs, mut from) = (String::new(), vec![], 0usize);
    loop {
        let v = api.json(&format!("{SPCLIENT}/playlist/v2/playlist/{}?format=json&decorate=length,attributes&from={from}&length=500", percent(id)))?;
        if let Some(n) = v["attributes"]["name"].as_str() { name = n.into(); }
        let items = v["contents"]["items"].as_array().cloned().unwrap_or_default();
        songs.extend(items.iter().filter_map(|i| i["uri"].as_str()).filter_map(|u| u.strip_prefix("spotify:track:")).map(String::from));
        from += items.len();
        if items.is_empty() || from as u64 >= v["length"].as_u64().unwrap_or(0) { break; }
    }
    Ok((name, songs))
}

// liked songs, newest first
fn liked(api: &Api, user: &str) -> Result<Vec<String>, String> {
    let (mut out, mut page) = (Vec::<(i64, String)>::new(), String::new());
    loop {
        let mut r = PageRequest::new();
        r.username = user.into(); r.set = "collection".into(); r.pagination_token = page; r.limit = 300;
        let body = r.write_to_bytes().map_err(|e| e.to_string())?;
        let res = PageResponse::parse_from_bytes(&api.proto("/collection/v2/paging", COLLECTION_TYPE, &body)?).map_err(|e| e.to_string())?;
        for i in &res.items { if let (false, Some(id)) = (i.is_removed, i.uri.strip_prefix("spotify:track:")) { out.push((i.added_at as i64, id.to_string())); } }
        page = res.next_page_token.clone();
        if page.is_empty() { break; }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(out.into_iter().map(|x| x.1).collect())
}

// title, artists, length and cover for many songs, 100 per request
fn details(app: &tauri::AppHandle, api: &Api, ids: &[String]) -> Result<HashMap<String, Value>, String> {
    let mut out = HashMap::new();
    for (n, chunk) in ids.chunks(100).enumerate() {
        progress(app, format!("Reading songs {}/{}…", n * 100 + chunk.len(), ids.len()));
        let mut req = BatchedEntityRequest::new();
        for id in chunk {
            let mut q = ExtensionQuery::new(); q.extension_kind = ExtensionKind::TRACK_V4.into();
            let mut e = EntityRequest::new(); e.entity_uri = format!("spotify:track:{id}"); e.query.push(q);
            req.entity_request.push(e);
        }
        let body = req.write_to_bytes().map_err(|e| e.to_string())?;
        let res = BatchedExtensionResponse::parse_from_bytes(&api.proto("/extended-metadata/v0/extended-metadata", "application/x-protobuf", &body)?).map_err(|e| e.to_string())?;
        for d in res.extended_metadata.iter().flat_map(|a| a.extension_data.iter()) {
            let Some(any) = d.extension_data.as_ref() else { continue };
            let Ok(t) = metadata::Track::parse_from_bytes(&any.value) else { continue };
            let Some(id) = d.entity_uri.strip_prefix("spotify:track:") else { continue };
            if t.name().is_empty() || SpotifyId::from_base62(id).is_err() { continue; }
            let artists: Vec<&str> = t.artist.iter().map(|a| a.name()).filter(|a| !a.is_empty()).collect();
            let cover = t.album.as_ref().and_then(|a| a.cover_group.as_ref()).and_then(|g| g.image.first())
                .map(|i| format!("https://i.scdn.co/image/{}", i.file_id().iter().map(|b| format!("{b:02x}")).collect::<String>())).unwrap_or_default();
            let secs = (t.duration() as f64 / 1000.0).round() as i64;
            out.insert(id.to_string(), json!({ "id": format!("sp:{id}"), "title": t.name(), "artist": artists.join(", "), "duration": secs, "thumb": cover, "source": "spotify",
                "url": format!("ytsearch1:{} {} audio#d={secs}", artists.first().copied().unwrap_or(""), t.name()) }));
        }
    }
    Ok(out)
}

fn read_library(app: &tauri::AppHandle, api: &Api, user: &str) -> Result<Value, String> {
    progress(app, "Reading your playlists…".into());
    let ids = rootlist(api, user)?;
    let (mut lists, mut skipped) = (vec![], 0);
    for (n, id) in ids.iter().enumerate() {
        progress(app, format!("Reading playlist {}/{}…", n + 1, ids.len()));
        match playlist(api, id) { Ok((name, songs)) if !songs.is_empty() => lists.push((name, songs)), Ok(_) => {}, Err(_) => skipped += 1 }
    }
    progress(app, "Reading your liked songs…".into());
    let liked_ids = liked(api, user);
    if ids.is_empty() && liked_ids.as_ref().map(|l| l.is_empty()).unwrap_or(true) { return Err(liked_ids.err().unwrap_or_else(|| "Spotify returned an empty library".into())); }
    let liked_failed = liked_ids.is_err();
    let liked_ids = liked_ids.unwrap_or_default();
    let mut all: Vec<String> = lists.iter().flat_map(|l| l.1.iter()).chain(liked_ids.iter()).cloned().collect();
    all.sort_unstable(); all.dedup();
    let songs = details(app, api, &all)?;
    let pick = |ids: &[String]| ids.iter().filter_map(|i| songs.get(i).cloned()).collect::<Vec<_>>();
    Ok(json!({ "playlists": lists.iter().map(|(n, s)| json!({ "name": n, "tracks": pick(s) })).collect::<Vec<_>>(), "liked": pick(&liked_ids), "skipped": skipped, "liked_failed": liked_failed }))
}

/* ---------- main method: the desktop app's sign-in ---------- */
fn token_path(app: &tauri::AppHandle) -> Result<PathBuf, String> { let d = app.path().app_data_dir().map_err(|e| e.to_string())?; let _ = fs::create_dir_all(&d); Ok(d.join("spotify-sync.token")) }
fn save_token(app: &tauri::AppHandle, t: &str) {
    let Ok(p) = token_path(app) else { return };
    if fs::write(&p, t).is_err() { return; }
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; let _ = fs::set_permissions(&p, fs::Permissions::from_mode(0o600)); }
}
// signs in once in the browser; afterwards the saved refresh token is enough
fn desktop_token(app: &tauri::AppHandle) -> Result<String, String> {
    let client = librespot_oauth::OAuthClientBuilder::new(CLIENT_ID, REDIRECT, SCOPES.to_vec()).open_in_browser().build().map_err(|e| e.to_string())?;
    let saved = token_path(app).ok().and_then(|p| fs::read_to_string(p).ok()).filter(|s| !s.is_empty());
    let tok = match saved.and_then(|s| client.refresh_token(s.trim()).ok().map(|t| (t, s))) {
        Some((mut t, old)) => { if t.refresh_token.is_empty() { t.refresh_token = old; } t }
        None => { progress(app, "Approve the sign-in in your browser…".into()); client.get_access_token().map_err(|e| e.to_string())? }
    };
    if !tok.refresh_token.is_empty() { save_token(app, &tok.refresh_token); }
    Ok(tok.access_token)
}

/* ---------- fallback: Spotify's web player in its own window ---------- */
// The web player fetches its own access token after you sign in. This only notes the token it is already using.
const WATCH: &str = r#"(()=>{if(location.hostname!=='open.spotify.com')return;const f=window.fetch;let last='';
window.fetch=function(i,o){try{const a=new Headers((o&&o.headers)||(i&&i.headers)||{}).get('authorization');
if(a&&a.startsWith('Bearer ')&&a!==last){last=a;history.replaceState(history.state,'',location.pathname+location.search+'#ritok='+a.slice(7))}}catch(e){}return f.apply(this,arguments)}})();"#;

fn web_token(app: &tauri::AppHandle) -> Result<(String, String), String> {
    if let Some(w) = app.get_webview_window("spweb") { let _ = w.close(); }
    let url = "https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F".parse().map_err(|_| "bad address".to_string())?;
    let w = WebviewWindowBuilder::new(app, "spweb", WebviewUrl::External(url)).title("Sign in to Spotify").inner_size(960.0, 760.0).center()
        .user_agent(UA).initialization_script(WATCH).build().map_err(|e| e.to_string())?;
    progress(app, "Sign in to Spotify in the window that opened…".into());
    let (start, mut seen) = (Instant::now(), String::new());
    loop {
        std::thread::sleep(Duration::from_secs(1));
        if app.get_webview_window("spweb").is_none() { return Err("The sign-in window was closed".into()); }
        if start.elapsed() > Duration::from_secs(600) { let _ = w.close(); return Err("Sign-in timed out".into()); }
        let token = w.url().ok().and_then(|u| u.fragment().and_then(|f| f.strip_prefix("ritok=")).map(String::from));
        if let Some(t) = token.filter(|t| *t != seen) {
            seen = t.clone();
            if let Ok(user) = account(&Api::new(t.clone(), true)) { let _ = w.close(); return Ok((t, user)); } // a signed-out player's token has no account
        }
    }
}

pub fn sync(app: &tauri::AppHandle, web: bool) -> Result<Value, String> {
    if web {
        let (token, user) = web_token(app)?;
        return read_library(app, &Api::new(token, true), &user);
    }
    let api = Api::new(desktop_token(app)?, false);
    let user = account(&api)?;
    read_library(app, &api, &user)
}
pub fn signed_in(app: &tauri::AppHandle) -> bool { token_path(app).map(|p| p.exists()).unwrap_or(false) }
pub fn sign_out(app: &tauri::AppHandle) {
    if let Ok(p) = token_path(app) { let _ = fs::remove_file(p); }
}
