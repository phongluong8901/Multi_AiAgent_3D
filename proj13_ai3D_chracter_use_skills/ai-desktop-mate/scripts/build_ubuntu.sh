#!/usr/bin/env bash
set -euo pipefail

# One-click Ubuntu 22.04 / 24.04 build script for Duck ai Manager (.deb + .AppImage)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

echo "[BUILD-UBUNTU] Checking required GTK3 / WebKitGTK 4.1 development libraries..."
MISSING_PKGS=()
for pkg in libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf libasound2-dev libudev-dev libx11-dev libxkbcommon-dev libvulkan1 libegl1; do
  if ! dpkg -s "${pkg}" >/dev/null 2>&1; then
    MISSING_PKGS+=("${pkg}")
  fi
done

if [ "${#MISSING_PKGS[@]}" -gt 0 ]; then
  echo "[BUILD-UBUNTU] Missing system packages: ${MISSING_PKGS[*]}"
  echo "[BUILD-UBUNTU] Install them with:"
  echo "  sudo apt-get update && sudo apt-get install -y ${MISSING_PKGS[*]} build-essential curl wget file libssl-dev"
  exit 1
fi

echo "[BUILD-UBUNTU] Installing npm dependencies (if needed)..."
if [ ! -d node_modules ]; then
  npm ci || npm install
fi

echo "[BUILD-UBUNTU] Building Ubuntu .deb package (with native GTK3/Cairo click-through & drag fix)..."
npx tauri build --config src-tauri/tauri.linux.conf.json --bundles deb
bash scripts/check_physics_deb.sh src-tauri/target/release/bundle/deb/*.deb

echo "[BUILD-UBUNTU] Building Ubuntu .AppImage package (optional)..."
if npx tauri build --config src-tauri/tauri.linux.conf.json --bundles appimage; then
  echo "[BUILD-UBUNTU] AppImage build succeeded."
else
  echo "[WARN] AppImage bundling skipped or failed (deb package is already ready)."
fi

echo "[SUCCESS] Ubuntu build artifacts:"
ls -lh src-tauri/target/release/bundle/deb/*.deb 2>/dev/null || true
ls -lh src-tauri/target/release/bundle/appimage/*.AppImage 2>/dev/null || true
