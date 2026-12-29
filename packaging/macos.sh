#!/usr/bin/env bash
# Puts the two builds (Apple chip and Intel) together as "RI Music.app" and wraps it in a .dmg. Experimental.
set -euo pipefail
ver="$(sed -n 's/^version = "\(.*\)"/\1/p' src-tauri/Cargo.toml | head -1)"
app="dist/RI Music.app"; c="$app/Contents"
rm -rf dist; mkdir -p "$c/MacOS" "$c/Resources" dist/icon.iconset
lipo -create target/aarch64-apple-darwin/release/ri-music target/x86_64-apple-darwin/release/ri-music -output "$c/MacOS/ri-music"
# the unpacked build for both kinds of Mac: the single-file one unpacks itself on every start, which made each lookup slow.
# A link to it sits next to the program, where the app looks first
curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos.zip -o dist/yt-dlp.zip
unzip -q dist/yt-dlp.zip -d "$c/Resources/yt-dlp"; rm dist/yt-dlp.zip
ln -s ../Resources/yt-dlp/yt-dlp_macos "$c/MacOS/yt-dlp"
chmod 755 "$c/MacOS/ri-music" "$c/Resources/yt-dlp/yt-dlp_macos"
for s in 16 32 128 256 512; do
  sips -z $s $s src-tauri/icons/icon.png --out "dist/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) src-tauri/icons/icon.png --out "dist/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns dist/icon.iconset -o "$c/Resources/icon.icns"; rm -rf dist/icon.iconset
cp LICENSE NOTICE "$c/Resources/"
cat > "$c/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>RI Music</string>
  <key>CFBundleDisplayName</key><string>RI Music</string>
  <key>CFBundleIdentifier</key><string>app.ri.music</string>
  <key>CFBundleExecutable</key><string>ri-music</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$ver</string>
  <key>CFBundleVersion</key><string>$ver</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.music</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
# no Apple developer account: signed "for itself" only, so Apple chips agree to run it
codesign --force -s - "$c/Resources/yt-dlp/yt-dlp_macos"
codesign --force -s - "$app"
codesign --verify --deep --strict "$app"
mkdir dist/dmg; cp -R "$app" dist/dmg/; ln -s /Applications dist/dmg/Applications
cp packaging/macos-readme.txt "dist/dmg/READ ME FIRST.txt"
# GitHub's Macs sometimes still hold the folder ("Resource busy"): try again
for i in 1 2 3 4 5; do hdiutil create -volname "RI Music" -srcfolder dist/dmg -ov -format UDZO "dist/RI-Music-$ver-mac.dmg" && break; [ $i = 5 ] && exit 1; sleep 15; done
rm -rf dist/dmg
