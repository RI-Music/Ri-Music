#!/usr/bin/env bash
# Opens the .app the way Finder does, once per self-test, and keeps each log. Usage: macos-test.sh <path to .app>
set -uo pipefail
app="$1"; data="$HOME/Library/Application Support/app.ri.music"; mkdir -p logs
for mode in uifix audio play; do
  rm -rf "$data" "$HOME/.local/share/app.ri.music" "$HOME/Library/WebKit/app.ri.music"
  echo "::group::self-test $mode"
  open -n "$app" --env "RI_SELFTEST=$mode" || echo "open failed"
  case $mode in uifix) secs=150;; audio) secs=100;; *) secs=45;; esac
  for i in $(seq 1 $secs); do
    sleep 1
    if [ "$i" = 20 ]; then screencapture -x "logs/screen-$mode.png" || true; echo "processes:"; pgrep -lf 'RI Music|WebContent|yt-dlp' || true; fi
    if [ "$i" -gt 10 ] && ! pgrep -f "RI Music.app/Contents/MacOS/ri-music" >/dev/null; then echo "app ended after ${i}s"; break; fi
  done
  pkill -f "RI Music.app/Contents/MacOS" || true; sleep 2
  grep -v "idle O" "$data/ri.log" | cut -c1-400 | tee "logs/$mode.log" || echo "NO LOG: the app did not get as far as writing one"
  echo "::endgroup::"
done
cp ~/Library/Logs/DiagnosticReports/*ri-music* logs/ 2>/dev/null && echo "CRASH REPORTS FOUND" || true
# Messa's test: the file as it arrives from the internet
xattr -w com.apple.quarantine "0081;$(printf %x $(date +%s));Safari;" "$app"; spctl -a -vv "$app" 2>&1 | tee logs/gatekeeper.log || true
grep -q "uifix test: PASS equalizer" logs/uifix.log && ! grep -q "uifix test: FAIL" logs/uifix.log
