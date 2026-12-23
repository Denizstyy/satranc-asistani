// Satranç Asistanı — Linux masaüstü uygulaması (Electron).
// Pencere çerçevesiz, her zaman üstte ve tüm çalışma alanlarında görünür ("yüzen panel").
"use strict";

const { app, BrowserWindow, ipcMain, Menu, Tray, globalShortcut, shell, nativeImage, screen } = require("electron");
const http = require("http");
const fs = require("fs");
const path = require("path");

// Wayland'da "her zaman üstte" çoğu masaüstünde çalışmaz; XWayland (X11) kullan.
// Başlatıcı betiği zaten --ozone-platform=x11 verir; bu satır doğrudan çalıştırma içindir.
if (process.platform === "linux" && !app.commandLine.hasSwitch("ozone-platform")) {
  app.commandLine.appendSwitch("ozone-platform", "x11");
}

const WEB_DIR = path.join(__dirname, "web");
const COMPACT = { width: 380, height: 545 };
const EXPANDED_EXTRA = 360;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

let win = null;
let tray = null;
let server = null;
let state = { x: undefined, y: undefined, width: COMPACT.width, height: COMPACT.height, opacity: 1, onTop: true, expanded: false };
const stateFile = () => path.join(app.getPath("userData"), "window-state.json");

function loadState() {
  try { Object.assign(state, JSON.parse(fs.readFileSync(stateFile(), "utf8"))); } catch { /* ilk çalıştırma */ }
}
function saveState() {
  if (win && !win.isDestroyed()) {
    const b = win.getBounds();
    Object.assign(state, { x: b.x, y: b.y, height: b.height, width: state.expanded ? b.width - EXPANDED_EXTRA : b.width });
  }
  try {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(state));
  } catch { /* yok say */ }
}

// Web dosyalarını yalnızca bu bilgisayardan (127.0.0.1) erişilebilen küçük bir sunucuyla ver:
// Web Worker + WASM file:// adreslerinde çalışmaz.
function startServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
      if (rel === "/") rel = "/index.html";
      const file = path.normalize(path.join(WEB_DIR, rel));
      if (!file.startsWith(WEB_DIR + path.sep)) { res.writeHead(403).end(); return; }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end(); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
        res.end(data);
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function applyOnTop() {
  if (!win) return;
  win.setAlwaysOnTop(state.onTop, "screen-saver");
  win.setVisibleOnAllWorkspaces(state.onTop, { visibleOnFullScreen: true });
}

function setExpanded(expanded) {
  if (!win) return;
  state.expanded = expanded;
  const b = win.getBounds();
  const width = expanded ? b.width + EXPANDED_EXTRA : Math.max(300, b.width - EXPANDED_EXTRA);
  const area = screen.getDisplayMatching(b).workArea;
  const x = Math.min(b.x, area.x + area.width - width);
  win.setBounds({ x: Math.max(area.x, x), y: b.y, width, height: b.height });
  saveState();
}

function toggleVisible() {
  if (!win) return;
  if (win.isVisible() && !win.isMinimized()) win.hide();
  else { win.show(); win.restore(); applyOnTop(); }
}

function trayMenu() {
  const opacity = (v) => ({
    label: `%${Math.round(v * 100)}`, type: "radio", checked: Math.abs(state.opacity - v) < 0.01,
    click: () => { state.opacity = v; win && win.setOpacity(v); saveState(); },
  });
  return Menu.buildFromTemplate([
    { label: "Göster / Gizle   (Ctrl+Alt+S)", click: toggleVisible },
    { label: "Her zaman üstte", type: "checkbox", checked: state.onTop, click: (i) => { state.onTop = i.checked; applyOnTop(); saveState(); } },
    { label: "Saydamlık", submenu: [1, 0.9, 0.8, 0.7, 0.6].map(opacity) },
    { label: "Konumu sıfırla", click: () => { if (win) { win.setBounds({ ...COMPACT, x: 40, y: 40 }); state.expanded = false; win.webContents.send("expanded", false); saveState(); } } },
    { type: "separator" },
    { label: "Çıkış", click: () => app.quit() },
  ]);
}

async function createWindow() {
  const port = await startServer();
  const icon = nativeImage.createFromPath(path.join(__dirname, "icon.png"));
  win = new BrowserWindow({
    x: state.x, y: state.y,
    width: state.width + (state.expanded ? EXPANDED_EXTRA : 0),
    height: state.height,
    minWidth: 260, minHeight: 360,
    frame: false,
    alwaysOnTop: state.onTop,
    skipTaskbar: false,
    backgroundColor: "#161b22",
    title: "Satranç Asistanı",
    icon,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setOpacity(state.opacity);
  applyOnTop();
  win.removeMenu();

  // Dış bağlantılar (lisans, kaynak kodu) sistem tarayıcısında açılsın.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(`http://127.0.0.1:${port}/`)) shell.openExternal(url);
    else if (url.startsWith(`http://127.0.0.1:${port}/`)) return { action: "allow" };
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}/`)) { e.preventDefault(); shell.openExternal(url); }
  });

  win.on("moved", saveState);
  win.on("resized", saveState);
  win.on("close", saveState);
  win.on("closed", () => { win = null; });

  await win.loadURL(`http://127.0.0.1:${port}/index.html${state.expanded ? "?expanded=1" : ""}`);

  try {
    tray = new Tray(icon.resize({ width: 22, height: 22 }));
    tray.setToolTip("Satranç Asistanı");
    tray.setContextMenu(trayMenu());
    tray.on("click", toggleVisible);
  } catch { /* bazı masaüstlerinde tepsi yok */ }
}

ipcMain.on("win:minimize", () => win && win.minimize());
ipcMain.on("win:close", () => app.quit());
ipcMain.on("win:expanded", (_e, v) => setExpanded(!!v));
ipcMain.on("win:opacity", (_e, v) => {
  const o = Math.min(1, Math.max(0.3, Number(v) || 1));
  state.opacity = o;
  if (win) win.setOpacity(o);
  if (tray) tray.setContextMenu(trayMenu());
  saveState();
});
ipcMain.handle("win:state", () => ({ opacity: state.opacity, expanded: state.expanded, onTop: state.onTop }));
ipcMain.on("win:ontop", (_e, v) => {
  state.onTop = !!v;
  applyOnTop();
  if (tray) tray.setContextMenu(trayMenu());
  saveState();
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (win) { win.show(); win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    loadState();
    await createWindow();
    globalShortcut.register("CommandOrControl+Alt+S", toggleVisible);
  });
  app.on("will-quit", () => { globalShortcut.unregisterAll(); if (server) server.close(); });
  app.on("window-all-closed", () => app.quit());
}
