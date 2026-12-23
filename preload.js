// Pencere kontrolleri için sayfaya küçük, güvenli bir köprü açar.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  minimize: () => ipcRenderer.send("win:minimize"),
  close: () => ipcRenderer.send("win:close"),
  setExpanded: (v) => ipcRenderer.send("win:expanded", !!v),
  setOpacity: (v) => ipcRenderer.send("win:opacity", v),
  setOnTop: (v) => ipcRenderer.send("win:ontop", !!v),
  getState: () => ipcRenderer.invoke("win:state"),
  onExpanded: (cb) => ipcRenderer.on("expanded", (_e, v) => cb(v)),
});
