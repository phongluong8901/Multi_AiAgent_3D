#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

BUNDLES="${1:-deb,appimage}"

echo "[INFO] Building Duck ai Manager for Linux (bundles: ${BUNDLES})"

if [ ! -d "node_modules" ]; then
  echo "[INFO] Installing npm dependencies..."
  npm install
fi

echo "[INFO] Running frontend TypeScript check and Vite production build..."
npm run build

echo "[INFO] Packaging Linux Tauri bundles (${BUNDLES})..."
# Workaround for linuxdeploy on newer distros (e.g., Ubuntu 24.04/26.04) with RELR sections
export NO_STRIP=true
npm run tauri -- build --config src-tauri/tauri.linux.conf.json --bundles "${BUNDLES}"

echo "[SUCCESS] Linux build completed. Artifacts:"
find src-tauri/target/release/bundle -maxdepth 2 \( -name "*.deb" -o -name "*.AppImage" -o -name "*.rpm" \) -ls 2>/dev/null || true
