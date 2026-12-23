#!/usr/bin/env bash
# Linux için hazır paketler üretir: dist/satranc-asistani-linux-<arch>.tar.gz
# Kullanım: bash scripts/package.sh [x64] [arm64]
set -euo pipefail
cd "$(dirname "$0")/.."
ELECTRON_VERSION="$(node -p 'require("./package.json").devDependencies.electron')"
ARCHES=("${@:-x64}")
[ $# -eq 0 ] && ARCHES=(x64 arm64)
mkdir -p dist .cache

for ARCH in "${ARCHES[@]}"; do
  ZIP=".cache/electron-v${ELECTRON_VERSION}-linux-${ARCH}.zip"
  if [ ! -s "$ZIP" ]; then
    curl -fL --retry 4 -o "$ZIP" \
      "https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-linux-${ARCH}.zip"
  fi
  OUT="dist/satranc-asistani-linux-${ARCH}"
  rm -rf "$OUT" && mkdir -p "$OUT"
  unzip -q "$ZIP" -d "$OUT"
  mv "$OUT/electron" "$OUT/satranc-asistani"
  rm -f "$OUT/resources/default_app.asar"
  mkdir -p "$OUT/resources/app"
  cp -r main.js preload.js icon.png web package.json "$OUT/resources/app/"
  cp icon.png "$OUT/icon.png"
  cp LICENSE "$OUT/LICENSE" 2>/dev/null || true
  tar -C dist -czf "dist/satranc-asistani-linux-${ARCH}.tar.gz" "satranc-asistani-linux-${ARCH}"
  echo "hazır: dist/satranc-asistani-linux-${ARCH}.tar.gz"
done
