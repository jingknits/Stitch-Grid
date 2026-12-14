// Preload: the only bridge between the web page and Electron.
// Exposes a small, fixed API as window.stitchgridNative — no raw Node access.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("stitchgridNative", {
  isElectron: true,

  // Native dialogs — each returns a path (or array of paths), or null if cancelled.
  showOpenDialog: (opts) => ipcRenderer.invoke("fs:showOpen", opts),
  showSaveDialog: (opts) => ipcRenderer.invoke("fs:showSave", opts),
  showDirectoryDialog: () => ipcRenderer.invoke("fs:showDirectory"),

  // File operations — only allowed on paths the user picked.
  readFile: (path) => ipcRenderer.invoke("fs:readFile", path), // → Uint8Array
  writeFile: (path, data) => ipcRenderer.invoke("fs:writeFile", path, data), // data: string | Uint8Array
  listDir: (path) => ipcRenderer.invoke("fs:listDir", path), // → [{ name, kind, path }]
  rename: (path, newName) => ipcRenderer.invoke("fs:rename", path, newName), // → new path

  // Close-with-unsaved-changes handshake. Returns an unsubscribe function.
  onCloseRequest: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("app:close-requested", listener);
    return () => ipcRenderer.removeListener("app:close-requested", listener);
  },
  respondClose: (dirty) => ipcRenderer.send("app:close-response", !!dirty),

  // "Open with → StitchGrid" from Explorer. getPendingOpenFile() returns the
  // path StitchGrid was launched with (or null) — call it once on startup.
  // onOpenFile(cb) fires for files opened while the app is already running.
  // Returns an unsubscribe function.
  getPendingOpenFile: () => ipcRenderer.invoke("app:take-pending-open-file"),
  onOpenFile: (callback) => {
    const listener = (_e, path) => callback(path);
    ipcRenderer.on("app:open-file", listener);
    return () => ipcRenderer.removeListener("app:open-file", listener);
  },
});
