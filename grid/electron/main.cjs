// Electron main process for StitchGrid (the desktop build).
//
// Dev:  `npm run electron:dev`   → loads the Vite dev server (hot reload).
// Prod: `npm run electron:start` / `electron:build` → serves dist-app/ over
//       the custom app:// protocol (so absolute "/assets/..." paths work and
//       a Content-Security-Policy can be attached).
//
// File access: the renderer never touches Node directly. preload.cjs exposes
// a small `window.stitchgridNative` API; src/electron/fsShim.js uses it to
// re-implement showOpenFilePicker / showSaveFilePicker / showDirectoryPicker,
// so the existing app code keeps working unchanged. The main process only
// reads/writes paths the user picked in a native dialog (or found inside a
// folder they picked) — see `approvedFiles` / `approvedDirs`.

const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const DEV_URL = process.env.VITE_DEV_SERVER_URL || null;
const DIST_DIR = path.join(__dirname, "..", "dist-app");
const APP_ORIGIN = "app://stitchgrid";

// ── Single instance ─────────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// ── "Open with → StitchGrid" ────────────────────────────────────────────────
// The installer (build/installer.nsh) lists StitchGrid in Explorer's
// "Open with" submenu for .json files, without making it the default app.
// Windows then launches StitchGrid.exe "<path>". If StitchGrid is already
// running, the single-instance lock routes that launch to `second-instance`
// below instead. Either way the path is approved for file IPC (so Save can
// write back to it) and handed to the renderer, which loads it exactly
// like File → Open.
function jsonPathFromArgv(argv) {
  for (let i = argv.length - 1; i >= 1; i--) {
    const a = argv[i];
    if (!a || a.startsWith("-") || !/\.json$/i.test(a)) continue;
    try {
      if (fs.statSync(a).isFile()) return path.resolve(a);
    } catch {
      /* not a real file — ignore */
    }
  }
  return null;
}

let pendingOpenPath = jsonPathFromArgv(process.argv);
let rendererReady = false; // true once the page has asked for pendingOpenPath

function openFileInApp(p) {
  approvedFiles.add(norm(p));
  if (mainWindow && rendererReady) {
    mainWindow.webContents.send("app:open-file", p);
  } else {
    pendingOpenPath = p; // picked up by app:take-pending-open-file
  }
}

// ── app:// protocol (production only) ───────────────────────────────────────
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

// Applied to every page/asset served from dist-app. Inline styles are needed
// because the whole app uses style={{...}}; data:/blob: cover SVG symbols,
// background images and canvas exports; web3forms is the Report Issue form.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https://api.web3forms.com",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

function registerAppProtocol() {
  protocol.handle("app", async (request) => {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname);
    if (rel === "/" || rel === "") rel = "/index.html";
    const full = path.normalize(path.join(DIST_DIR, rel));
    if (!full.startsWith(DIST_DIR + path.sep)) {
      return new Response("Not found", { status: 404 });
    }
    try {
      const data = await fs.promises.readFile(full);
      const type = MIME[path.extname(full).toLowerCase()] || "application/octet-stream";
      return new Response(data, {
        headers: { "content-type": type, "content-security-policy": CSP },
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

// ── Path allowlist for file IPC ────────────────────────────────────────────
const approvedFiles = new Set();
const approvedDirs = new Set();
const norm = (p) => path.resolve(p);

function assertFile(p) {
  const n = norm(p);
  if (!approvedFiles.has(n)) throw new Error("Access to this file was not granted.");
  return n;
}
function assertDir(p) {
  const n = norm(p);
  if (!approvedDirs.has(n)) throw new Error("Access to this folder was not granted.");
  return n;
}

// Converts the File System Access API `types` option into Electron filters.
function toFilters(types) {
  if (!Array.isArray(types) || types.length === 0) return undefined;
  return types.map((t) => ({
    name: t.description || "Files",
    extensions: Object.values(t.accept || {})
      .flat()
      .map((e) => String(e).replace(/^\./, "")),
  }));
}

function registerIpc() {
  // The renderer calls this once on startup (and after any reload): returns
  // a file passed on the command line, if any, and from then on files are
  // pushed with "app:open-file".
  ipcMain.handle("app:take-pending-open-file", () => {
    rendererReady = true;
    const p = pendingOpenPath;
    pendingOpenPath = null;
    if (p) approvedFiles.add(norm(p));
    return p;
  });

  ipcMain.handle("fs:showOpen", async (e, opts = {}) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const res = await dialog.showOpenDialog(win, {
      properties: opts.multiple ? ["openFile", "multiSelections"] : ["openFile"],
      filters: toFilters(opts.types),
    });
    if (res.canceled) return null;
    res.filePaths.forEach((p) => approvedFiles.add(norm(p)));
    return res.filePaths;
  });

  ipcMain.handle("fs:showSave", async (e, opts = {}) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const res = await dialog.showSaveDialog(win, {
      defaultPath: opts.suggestedName || undefined,
      filters: toFilters(opts.types),
    });
    if (res.canceled || !res.filePath) return null;
    approvedFiles.add(norm(res.filePath));
    return res.filePath;
  });

  ipcMain.handle("fs:showDirectory", async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const res = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
    if (res.canceled || !res.filePaths[0]) return null;
    approvedDirs.add(norm(res.filePaths[0]));
    return res.filePaths[0];
  });

  ipcMain.handle("fs:readFile", async (_e, p) => {
    return fs.promises.readFile(assertFile(p));
  });

  ipcMain.handle("fs:writeFile", async (_e, p, data) => {
    const target = assertFile(p);
    const buf = typeof data === "string" ? data : Buffer.from(data);
    await fs.promises.writeFile(target, buf);
  });

  ipcMain.handle("fs:listDir", async (_e, p) => {
    const dir = assertDir(p);
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const ent of entries) {
      const child = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        approvedDirs.add(child);
        out.push({ name: ent.name, kind: "directory", path: child });
      } else if (ent.isFile()) {
        approvedFiles.add(child);
        out.push({ name: ent.name, kind: "file", path: child });
      }
    }
    return out;
  });

  // Mirrors FileSystemHandle.move(newName): rename in place, same folder.
  // Refuses to overwrite an existing file, so the app falls back to Save As.
  ipcMain.handle("fs:rename", async (_e, p, newName) => {
    const src = assertFile(p);
    if (!newName || /[\\/]/.test(newName)) throw new Error("Invalid file name.");
    const dest = path.join(path.dirname(src), newName);
    if (dest.toLowerCase() !== src.toLowerCase() && fs.existsSync(dest)) {
      throw new Error("A file with that name already exists.");
    }
    await fs.promises.rename(src, dest);
    approvedFiles.delete(src);
    approvedFiles.add(norm(dest));
    return dest;
  });
}

// ── Window ──────────────────────────────────────────────────────────────────
let mainWindow = null;

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: "#ffffff",
    icon: path.join(__dirname, "icon.png"), // window/taskbar icon (installer uses build/icon.ico)
    autoHideMenuBar: true,
    // Frameless look: the app's TopBar is the title bar. Windows still draws
    // its native minimize / maximize / close buttons over the TopBar's right
    // end, in the TopBar's colours. Height must match TOPBAR_HEIGHT in
    // src/constants.js.
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#DDDDDD", symbolColor: "#4B4B4B", height: 48 },
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow = win;

  // The canvas handles its own pinch-zoom; stop Chromium zooming the whole page.
  win.webContents.setVisualZoomLevelLimits(1, 1);

  win.once("ready-to-show", () => win.show());
  // A reload starts a fresh page that must ask for pending files again.
  win.webContents.on("did-start-loading", () => { rendererReady = false; });

  // Links that try to open a new window (Report Issue, help links, etc.)
  // go to the user's default browser instead of a bare Electron window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    const allowed = DEV_URL ? url.startsWith(DEV_URL) : url.startsWith(APP_ORIGIN);
    if (!allowed) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  // DevTools via F12 / Ctrl+Shift+I, only when not packaged.
  if (!app.isPackaged) {
    win.webContents.on("before-input-event", (_e, input) => {
      const isToggle =
        input.type === "keyDown" &&
        (input.key === "F12" || (input.control && input.shift && input.key.toLowerCase() === "i"));
      if (isToggle) win.webContents.toggleDevTools();
    });
  }

  // ── Unsaved-changes guard ───────────────────────────────────────────────
  // beforeunload can't show a prompt in Electron, so the main process asks
  // the renderer whether there are unsaved changes and shows a native dialog.
  let allowClose = false;
  let closePending = false;
  let closeTimer = null;
  win.on("close", (e) => {
    if (allowClose) return;
    e.preventDefault();
    if (closePending) return; // a check or dialog is already in progress
    closePending = true;
    win.webContents.send("app:close-requested");
    // If the page never answers (crashed / still loading), close anyway.
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      allowClose = true;
      win.close();
    }, 3000);
  });
  ipcMain.removeAllListeners("app:close-response");
  ipcMain.on("app:close-response", async (e, dirty) => {
    if (e.sender !== win.webContents) return;
    clearTimeout(closeTimer);
    if (dirty) {
      const { response } = await dialog.showMessageBox(win, {
        type: "warning",
        buttons: ["Discard changes", "Cancel"],
        defaultId: 1,
        cancelId: 1,
        title: "Unsaved changes",
        message: "You have unsaved changes.",
        detail: "If you close StitchGrid now, your changes will be lost.",
      });
      if (response !== 0) {
        closePending = false;
        return;
      }
    }
    allowClose = true;
    win.close();
  });

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadURL(`${APP_ORIGIN}/index.html`);
  }
}

app.on("second-instance", (_e, argv) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
  const p = jsonPathFromArgv(argv);
  if (p) openFileInApp(p);
});

// ── Auto-updates ────────────────────────────────────────────────────────────
// Packaged builds only. On launch (and once a day after that), check GitHub Releases (the "publish"
// settings in package.json) for a newer version and download it in the
// background. When it's ready, ask before restarting; "Later" installs it
// the next time StitchGrid is closed. Restarting goes through the normal
// close path, so the unsaved-changes prompt still applies (cancelling it
// just postpones the update to the next close). Failures (offline, GitHub
// down) are logged and otherwise ignored.
function setupAutoUpdates(win) {
  if (!app.isPackaged) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require("electron-updater"));
  } catch (err) {
    console.error("[updater] electron-updater not available:", err?.message || err);
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("error", (err) => {
    console.error("[updater]", err?.message || err);
  });

  let prompted = false;
  autoUpdater.on("update-downloaded", async (info) => {
    if (prompted || win.isDestroyed()) return;
    prompted = true;
    const { response } = await dialog.showMessageBox(win, {
      type: "info",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
      title: "Update ready",
      message: info?.version ? `StitchGrid ${info.version} is ready to install.` : "A StitchGrid update is ready to install.",
      detail: "Restart StitchGrid to finish updating. If you choose Later, the update will be installed the next time you close StitchGrid.",
    });
    if (response === 0) {
      // Silent install, then relaunch StitchGrid.
      autoUpdater.quitAndInstall(true, true);
    }
  });

  // Check at launch, then again once a day while StitchGrid stays open.
  // An hourly tick compares wall-clock time instead of a single 24 h timer,
  // so a PC that slept overnight still checks soon after waking. Once an
  // update has downloaded there's nothing more to fetch, so checks stop.
  const DAY_MS = 24 * 60 * 60 * 1000;
  let lastCheck = 0;
  let checking = false;
  let downloaded = false;
  autoUpdater.on("update-downloaded", () => { downloaded = true; });

  const check = () => {
    if (checking || downloaded) return;
    checking = true;
    lastCheck = Date.now();
    autoUpdater
      .checkForUpdates()
      .catch((err) => console.error("[updater] check failed:", err?.message || err))
      .finally(() => { checking = false; });
  };

  check();
  const timer = setInterval(() => {
    if (downloaded) { clearInterval(timer); return; }
    if (Date.now() - lastCheck >= DAY_MS) check();
  }, 60 * 60 * 1000);
}

app.whenReady().then(() => {
  // No native menu: the in-app TopBar is the menu. This also removes the
  // default Ctrl+R (reload) / Ctrl+W accelerators that could lose work.
  Menu.setApplicationMenu(null);
  if (!DEV_URL) registerAppProtocol();
  registerIpc();
  createWindow();
  setupAutoUpdates(mainWindow);
});

app.on("window-all-closed", () => {
  app.quit();
});
