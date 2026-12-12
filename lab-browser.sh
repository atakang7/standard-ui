#!/bin/sh
# Lab browser: Axon's Chrome hub plus a headless Chromium with the bridge extension.
# Axon tries the PC Chrome (AXON_CHROME_HUB) first and falls back to this one.
# The profile lives on the volume, so sign-ins (ChatGPT, etc.) survive restarts.
PROFILE="$HOME/.config/axon/lab-chrome"
mkdir -p "$PROFILE"
rm -f "$PROFILE"/Singleton*
while true; do
  node /opt/axon-browser/mentor-bridge.cjs --hub >/dev/null 2>&1 &
  HUB=$!
  chromium --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
    --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check \
    --disable-extensions-except=/opt/axon-browser/extension --load-extension=/opt/axon-browser/extension \
    about:blank >/dev/null 2>&1
  kill $HUB 2>/dev/null
  sleep 5
done
