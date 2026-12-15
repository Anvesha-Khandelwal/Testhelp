#!/bin/zsh
# ─────────────────────────────────────────────────────────────
#  EduManager — Build Android APK
#  Usage:
#    ./build-apk.sh                       # builds with no backend URL baked in
#    ./build-apk.sh http://192.168.1.5:4000   # bakes your server LAN IP into the APK
#    ./build-apk.sh https://your-domain.com   # bakes your deployed URL into the APK
# ─────────────────────────────────────────────────────────────
set -e
SCRIPT_DIR="${0:A:h}"
CLIENT="$SCRIPT_DIR/erp-client"
export ANDROID_HOME=/Users/anveshakhandelwal/Library/Android/sdk
export PATH=$ANDROID_HOME/platform-tools:$PATH

API_URL="${1:-}"

echo ""
echo "  ╔══════════════════════════════════════════╗"
echo "  ║     EduManager — Build Android APK       ║"
echo "  ╚══════════════════════════════════════════╝"
echo ""

if [[ -n "$API_URL" ]]; then
  echo "  Backend URL baked in: $API_URL"
  echo "  VITE_API_URL=$API_URL" > "$CLIENT/.env.production"
else
  echo "  No backend URL specified."
  echo "  The app will show a 'Server URL' screen on first launch."
  rm -f "$CLIENT/.env.production"
fi

# 1. Build React frontend
echo ""
echo "  Step 1/3 — Building React frontend…"
cd "$CLIENT"
npm run build

# 2. Sync web assets into Android project
echo "  Step 2/3 — Syncing into Android project…"
node_modules/.bin/cap sync android

# 3. Build APK
echo "  Step 3/3 — Building APK (release)…"
cd "$CLIENT/android"
./gradlew assembleRelease --quiet

# Copy output
cd "$SCRIPT_DIR"
cp "$CLIENT/android/app/build/outputs/apk/release/app-release.apk" \
   "$SCRIPT_DIR/EduManager-release.apk"

echo ""
echo "  ✅  APK ready!"
echo "  📦  $SCRIPT_DIR/EduManager-release.apk"
echo "      $(du -sh $SCRIPT_DIR/EduManager-release.apk | cut -f1)"
echo ""
echo "  Install on a USB-connected phone:"
echo "    adb install -r $SCRIPT_DIR/EduManager-release.apk"
echo ""
echo "  Or transfer the file to your phone and open it."
echo ""
