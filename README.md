<div align="center">

<img src="assets/ri-128.png" width="96" alt="RI Music logo">

# RI Music

[![Release](https://img.shields.io/github/v/release/RI-Music/Ri-Music?color=e8476a)](https://github.com/RI-Music/Ri-Music/releases/latest) [![License](https://img.shields.io/badge/license-GPL--3.0-8b7bff)](LICENSE) ![Linux, Windows and Mac](https://img.shields.io/badge/runs%20on-Linux%20%7C%20Windows%20%7C%20macOS%20(test)-34c98a)

<a href="https://www.paypal.com/ncp/payment/BR8EPXA9AKQYU"><img src="https://raw.githubusercontent.com/RI-Music/Ri-Music/main/docs/images/support.svg" height="50" alt="Buy me a coffee (PayPal)"></a>&nbsp;&nbsp;<a href="https://www.instagram.com/ri.projects"><img src="https://raw.githubusercontent.com/RI-Music/Ri-Music/main/docs/images/instagram-ri.svg" height="50" alt="Instagram @ri.projects"></a>

**A light, glassy music player for Linux and Windows, now with a Mac test version.**<br>Songs, videos, big lyrics, live radio and a DJ that mixes on the beat, in one window.

[**Download**](https://github.com/RI-Music/Ri-Music/releases/latest) · [Website](https://ri-music.github.io/Ri-Music/) · [What it can do](#what-it-can-do) · [How it works](#how-it-works) · [Make a mod](docs/MODS.md)

<img src="docs/images/demo.gif" width="860" alt="Playing a song, opening the player with moving lyrics and switching on a mod">

<br><br>

</div>

## What is RI Music?

RI Music is a free, open source music player for your computer (Linux and Windows, and macOS 13+ as a test version). You search for a song, press play, and it plays, without ads and without needing an account.

It brings the places your music lives into one window: YouTube Music, YouTube, SoundCloud, your own files and your home music server. Songs you play are saved on your computer, so they start at once the next time. The player is built around a record: a turntable whose arm follows the song, big lyrics that move with the words, and **DJ Ri**, which blends one song into the next on the beat.

## A look inside

| Home | Now playing, with lyrics that follow the song |
| :---: | :---: |
| <img src="docs/images/home.webp" alt="Home screen with records you played before"> | <img src="docs/images/player.webp" alt="Player with a turning record and synced lyrics"> |
| **Your library as record spines** | **Live radio from all over the world** |
| <img src="docs/images/library.webp" alt="Playlists shown like record spines on a shelf"> | <img src="docs/images/radio.webp" alt="Radio stations and countries"> |
| **Up next: drag songs where you want them** | **Search that finds it in three letters** |
| <img src="docs/images/queue.webp" alt="The list of coming songs, one being dragged"> | <img src="docs/images/search.webp" alt="Search suggestions with songs from the library"> |
| **The Apple theme** | **Light mode** |
| <img src="docs/images/apple.webp" alt="Home screen in the Apple theme"> | <img src="docs/images/light.webp" alt="Home screen in light colours"> |
| **Mods: change the sound and the look** | **Equalizer and sound settings** |
| <img src="docs/images/mods.webp" alt="The Mods page in Settings"> | <img src="docs/images/audio.webp" alt="Equalizer with ten bands"> |
| **The Noir mod** | **Terminal + Old TV + Neon together** |
| <img src="docs/images/noir.webp" alt="Player in black and white"> | <img src="docs/images/retro.webp" alt="Player with scan lines and a typewriter font"> |

<sub>The songs, artists, covers and stations in these pictures are made up for the demo.</sub>

## What it can do

### Find and play
- **Many sources:** YouTube Music, YouTube, SoundCloud, local files, Navidrome / Subsonic, Jellyfin and Plex.
- **Your Spotify lists:** bring over playlists and liked songs; the songs play from YouTube Music.
- **Search that helps:** recent searches, your own library first, then suggestions while you type.
- **Videos** without ads, and **live radio** from all over the world, by genre or country.
- **Quick:** a new song starts in about a second, and a song you played before almost at once.

### The player
- **A turntable that works:** the arm follows the song. Click it to play or stop, drag it to jump.
- **Big lyrics** that follow the words, from LRCLIB and YouTube Music.
- **Up next:** drag songs into order, send one to the front, or empty the list.
- **Similar songs** and AutoPlay when your list runs out.
- **Mini player,** media keys, a tray icon and lyrics widgets for KDE Plasma.

### DJ Ri
- **What it is:** a DJ built into the app. Turn it on in Settings > Playback & DJ.
- **What it does:** finds the beat of two songs and blends them in time. When their speeds are too far apart, it rides a filter instead.
- **Whole playlists:** *DJ mix* plays a list in an order that blends well, and *Save smooth order* keeps that order.
- It runs on your computer, with no AI models to download. Beat finding can misjudge some songs.

### Sound
- 10-band equalizer, crossfade, gapless playback, skip silence, volume levelling.
- SponsorBlock skips the talking parts of music videos. A sleep timer fades out.

### Your library
- Playlists shown as record spines on a shelf, or as a 3D cover flow.
- **Downloads** as normal audio files, so they play with no internet.
- Scrobbling to Last.fm and ListenBrainz, and Discord status.

### Make it yours
- 12 themes, including an Apple-like one, in dark and light.
- **Updates itself:** it looks for a new version, checks the download and installs it. Packages from your system ask for your password first. Switch it off in Settings > About. The Mac test version does not update itself.
- **Mods:** slowed + reverb, nightcore, 8D, lo-fi, karaoke, seven looks, and [your own](docs/MODS.md).
- Your own keyboard shortcuts and CSS.

### Light on your computer
It rests when you are not using it. **Light mode** (no blur, nothing spins) turns on by itself on small computers, and you can switch it on anywhere.

### Privacy
No account needed, no analytics or tracker, and no server of ours: your library stays on your computer. Songs, searches and lyrics are requested from the music and lyrics services you use.

## Support

RI Music is free. If you like it, you can [**donate with PayPal**](https://www.paypal.com/ncp/payment/BR8EPXA9AKQYU).

## How it works

```mermaid
flowchart LR
    A([You click a song]) --> B{Already<br>on disk?}
    B -- yes --> P([It plays at once])
    B -- no --> C[Find the stream] --> D[Play it while<br>saving it to disk] --> P
    P --> N[Get the next<br>songs ready]
    P -. stream breaks .-> R[Get a new stream,<br>same second] -.-> P
```

The screen is plain HTML, CSS and JavaScript. A small Rust program behind it finds the songs, saves them and hands them to the player. There is no server of ours in between: the app talks to the music services straight from your computer.

## Download

Get the newest version from [**Releases**](https://github.com/RI-Music/Ri-Music/releases/latest). It needs a 64-bit PC.

| Your computer | File | How |
| --- | --- | --- |
| Mac, macOS 13+ (**test version**) | `...-mac.dmg` | drag to Applications, see below |
| Windows 10 / 11 (**beta**) | `...-setup.exe` (or the `.zip`) | run it |
| Ubuntu 22.04+, Debian 12+, Mint 21+, Pop!_OS | `.deb` | `sudo apt install ./ri-music_*.deb` |
| Fedora | `.rpm` | `sudo dnf install ./ri-music-*.rpm` |
| openSUSE | `.rpm` | `sudo zypper install ./ri-music-*.rpm` |
| Arch, Manjaro, EndeavourOS | `.pkg.tar.zst` | `sudo pacman -U ./ri-music-*.pkg.tar.zst` |
| Any other Linux | `.AppImage` | `chmod +x RI-Music-*.AppImage`, then run it (needs `python3`) |

A `.tar.gz` is there too, if you prefer to unpack and run `./install.sh`. Alpine and other musl systems, and ARM computers, are not covered.

**On a Mac** this is a test version: it has not been used on a real MacBook yet, YouTube songs are untested there, and it does not update itself. While a sound effect is on, songs cannot be slowed down. It is not signed by Apple, so the first time:

1. Drag *RI Music* into Applications and open it. The Mac says it cannot check it: click *Done* (not *Move to Bin*).
2. Open System Settings > Privacy & Security, scroll down and click *Open Anyway*, then enter your password.

Windows may warn that the file is not signed: choose *More info*, then *Run anyway*. It has not had daily use yet, so please open an issue if something is wrong.

With the `.tar.gz` you install WebKitGTK 4.1, libayatana-appindicator, the GStreamer plugins and `yt-dlp` yourself (names are below). If the window stays blank, start the app with `RI_SAFE_RENDER=1`.

## Build it yourself

You need Linux with [Rust](https://rustup.rs), Python 3 with pip, and WebKitGTK 4.1.

```bash
# Debian / Ubuntu
sudo apt install build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-libav python3-pip
# Fedora
sudo dnf install gcc pkgconf webkit2gtk4.1-devel libayatana-appindicator-gtk3-devel librsvg2-devel gstreamer1-plugins-good gstreamer1-plugins-bad-free gstreamer1-plugin-libav python3-pip
# Arch
sudo pacman -S --needed base-devel webkit2gtk-4.1 libayatana-appindicator librsvg gst-plugins-good gst-plugins-bad gst-libav python-pip
```

Then, in this folder:

```bash
bash setup.sh
./ri-music.sh
```

The first start builds the app and takes some minutes. If the window stays blank, try `RI_SAFE_RENDER=1 ./ri-music.sh`.

## Spotify

**Sync without a developer key:** **Sources & accounts > Spotify > Sign in and sync my Spotify** brings over your playlists and liked songs. It uses the sign-in of Spotify's own desktop app (the method [Mystify](https://github.com/Angelydapeely56/Mystify) uses), with Spotify's web player as a second try. Spotify does not offer either to other apps, so it can stop working, or Spotify can restrict an account that uses it. If you would rather not, export a zip with [Exportify](https://exportify.net) and import it.

**With your own API key:** make a free app on [developer.spotify.com](https://developer.spotify.com/dashboard) with the redirect address that Settings shows, and paste its Client ID in **Settings > Sources & accounts**. To build your id in, set `RI_SPOTIFY_CLIENT_ID` while building.

## How it is put together

| Where | What |
| --- | --- |
| `ui/` | the screen: plain HTML, CSS and JavaScript, no build step |
| `ui/app.js` | player, queue, lyrics, recovery when a stream fails |
| `ui/dj.js`, `ui/dj.worker.js` | DJ Ri: the mixer, and the part that finds beats |
| `ui/search.js` | search and suggestions |
| `ui/mods.js`, `mods/` | mods and the two examples |
| `src-tauri/src/main.rs` | commands, search, accounts, local player server |
| `src-tauri/src/yt.rs` | fast YouTube lookups and downloads |
| `src-tauri/src/store.rs` | songs on disk, preparing what comes next |
| `widget/` | KDE Plasma lyrics widgets |
| `packaging/` | scripts that make the release files (`.deb`, `.rpm`, Arch, AppImage, `.tar.gz`, Windows setup) |

Tests: `cd src-tauri && cargo test --release`. Your library, settings and log (`ri.log`) are in `~/.local/share/app.ri.music`.

## Thanks

Ideas from Appy Music, AutoMix Engine, OpenTubeX, ytm-rs, Spotifast, YesPlayMusic, Pear Desktop, OpenRadio, Sonora and ReChord. Built on Tauri, librespot and yt-dlp. Lyrics from LRCLIB, radio from Radio Browser, skips from SponsorBlock.

RI Music is a personal project and is not connected to YouTube, Spotify or SoundCloud. Follow their terms and the law where you live.

## License

You may use, change and share RI Music under the [GNU GPL 3.0](LICENSE). In short:

- **Say you used it:** keep the line "Based on RI Music by Ri" in your README or About page ([NOTICE](NOTICE)).
- **Share alike:** if you share your version, share its code under the same license.
