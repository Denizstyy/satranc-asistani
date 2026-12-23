#!/usr/bin/env bash
# Satranç Asistanı — Linux kurulumu (kullanıcı klasörüne, sudo gerekmez)
#   curl -fsSL https://raw.githubusercontent.com/Denizstyy/satranc-asistani/main/install.sh | bash
# Kaldırmak için:
#   curl -fsSL https://raw.githubusercontent.com/Denizstyy/satranc-asistani/main/install.sh | bash -s -- --uninstall
set -euo pipefail

REPO="${SATRANC_REPO:-Denizstyy/satranc-asistani}"
BRANCH="${SATRANC_BRANCH:-main}"
APP="satranc-asistani"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
DEST="$DATA/$APP"
BIN="$HOME/.local/bin"
DESKTOP="$DATA/applications/$APP.desktop"
ICON_DIR="$DATA/icons/hicolor/512x512/apps"

say() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mHata:\033[0m %s\n' "$*" >&2; exit 1; }

if [ "${1:-}" = "--uninstall" ]; then
  rm -rf "$DEST" "$BIN/$APP" "$DESKTOP" "$ICON_DIR/$APP.png"
  rm -f "${XDG_CONFIG_HOME:-$HOME/.config}/autostart/$APP.desktop"
  command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true
  say "Satranç Asistanı kaldırıldı."
  exit 0
fi

[ "$(uname -s)" = "Linux" ] || die "Bu betik yalnızca Linux içindir."
case "$(uname -m)" in
  x86_64|amd64) ARCH=x64 ;;
  aarch64|arm64) ARCH=arm64 ;;
  *) die "Desteklenmeyen işlemci: $(uname -m) (x86_64 veya arm64 gerekir)" ;;
esac
command -v curl >/dev/null || die "curl gerekli (ör. sudo apt install curl)"
command -v tar >/dev/null || die "tar gerekli"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fetch() { curl -fL --retry 3 --progress-bar -o "$2" "$1"; }

say "Hazır paket indiriliyor ($ARCH)…"
if fetch "https://github.com/$REPO/releases/latest/download/$APP-linux-$ARCH.tar.gz" "$TMP/app.tar.gz" 2>/dev/null; then
  tar -xzf "$TMP/app.tar.gz" -C "$TMP"
  SRC="$TMP/$APP-linux-$ARCH"
else
  # Hazır paket yoksa: kaynak kodu + resmi Electron paketinden burada birleştir.
  say "Hazır paket bulunamadı, kaynak koddan hazırlanıyor…"
  fetch "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" "$TMP/src.tar.gz"
  mkdir -p "$TMP/src" && tar -xzf "$TMP/src.tar.gz" -C "$TMP/src" --strip-components=1
  EV="$(sed -n 's/.*"electron": *"\([0-9.]*\)".*/\1/p' "$TMP/src/package.json")"
  [ -n "$EV" ] || die "Electron sürümü okunamadı"
  say "Electron $EV indiriliyor…"
  fetch "https://github.com/electron/electron/releases/download/v$EV/electron-v$EV-linux-$ARCH.zip" "$TMP/electron.zip"
  SRC="$TMP/$APP-linux-$ARCH"
  mkdir -p "$SRC"
  if command -v unzip >/dev/null; then unzip -q "$TMP/electron.zip" -d "$SRC"
  elif command -v python3 >/dev/null; then python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$TMP/electron.zip" "$SRC"
  else die "unzip veya python3 gerekli (ör. sudo apt install unzip)"; fi
  mv "$SRC/electron" "$SRC/$APP"
  rm -f "$SRC/resources/default_app.asar"
  mkdir -p "$SRC/resources/app"
  cp -r "$TMP/src/main.js" "$TMP/src/preload.js" "$TMP/src/icon.png" "$TMP/src/web" "$TMP/src/package.json" "$SRC/resources/app/"
  cp "$TMP/src/icon.png" "$SRC/icon.png"
fi

say "Kuruluyor: $DEST"
rm -rf "$DEST"
mkdir -p "$(dirname "$DEST")" "$BIN" "$DATA/applications" "$ICON_DIR"
mv "$SRC" "$DEST"
# python ile açılan zip'te çalıştırma izinleri kaybolur
chmod +x "$DEST/$APP" "$DEST"/chrome_crashpad_handler 2>/dev/null || true
cp "$DEST/icon.png" "$ICON_DIR/$APP.png"

# Başlatıcı: X11/XWayland ile çalışır (Wayland'da "her zaman üstte" için gerekli).
# Ubuntu 23.10+ gibi sistemlerde Chromium kum havuzu kısıtlandığı için --no-sandbox kullanılır;
# uygulama yalnızca kendi yerel dosyalarını açar.
cat > "$BIN/$APP" <<LAUNCH
#!/usr/bin/env bash
exec "$DEST/$APP" --ozone-platform=x11 --no-sandbox "\$@"
LAUNCH
chmod +x "$BIN/$APP"

cat > "$DESKTOP" <<DESK
[Desktop Entry]
Type=Application
Name=Satranç Asistanı
Comment=Ekranın üzerinde yüzen Stockfish analiz paneli
Exec=$BIN/$APP
Icon=$APP
Terminal=false
Categories=Game;BoardGame;
Keywords=chess;satranç;stockfish;
DESK
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true

say "Kurulum tamam!"
echo "  Başlat:      $APP   (veya uygulama menüsünden \"Satranç Asistanı\")"
echo "  Göster/gizle: Ctrl+Alt+S"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "  Not: $BIN PATH içinde değil; şu komutla başlatın: $BIN/$APP" ;; esac
