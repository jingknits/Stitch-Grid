// Electron-only stand-in for the browser's File System Access API.
//
// The web app already uses window.showOpenFilePicker / showSaveFilePicker /
// showDirectoryPicker and the handle methods below. When running inside
// Electron (window.stitchgridNative exists), this replaces those three
// functions with versions backed by native Windows dialogs and Node's fs
// (via electron/preload.cjs), so useGridState.js, exportUtils.js and
// TopBar.jsx don't need Electron-specific code paths.
//
// Handle surface implemented (only what StitchGrid uses):
//   file:      kind, name, getFile(), createWritable() → write()/close(), move(newName)
//   directory: kind, name, values() (async iterator of handles)
//
// In a normal browser this module does nothing.

const native = typeof window !== "undefined" ? window.stitchgridNative : undefined;

const baseName = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;

const abortError = () => new DOMException("The user aborted a request.", "AbortError");

async function toBytes(data) {
  if (typeof data === "string") return data;
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data && typeof data === "object" && "data" in data) return toBytes(data.data); // { type: "write", data }
  throw new TypeError("Unsupported data passed to write().");
}

class NativeFileHandle {
  constructor(path) {
    this.kind = "file";
    this._path = path;
    this.name = baseName(path);
  }

  async getFile() {
    const bytes = await native.readFile(this._path);
    return new File([bytes], this.name);
  }

  async createWritable() {
    const chunks = [];
    const path = this._path;
    return {
      async write(data) {
        chunks.push(await toBytes(data));
      },
      async close() {
        let out;
        if (chunks.every((c) => typeof c === "string")) {
          out = chunks.join("");
        } else {
          const enc = new TextEncoder();
          const parts = chunks.map((c) => (typeof c === "string" ? enc.encode(c) : c));
          const total = parts.reduce((n, p) => n + p.byteLength, 0);
          out = new Uint8Array(total);
          let offset = 0;
          for (const p of parts) {
            out.set(p, offset);
            offset += p.byteLength;
          }
        }
        await native.writeFile(path, out);
      },
      async abort() {
        chunks.length = 0;
      },
    };
  }

  async move(newName) {
    this._path = await native.rename(this._path, newName);
    this.name = baseName(this._path);
  }
}

class NativeDirectoryHandle {
  constructor(path) {
    this.kind = "directory";
    this._path = path;
    this.name = baseName(path);
  }

  async *values() {
    const entries = await native.listDir(this._path);
    for (const e of entries) {
      yield e.kind === "directory" ? new NativeDirectoryHandle(e.path) : new NativeFileHandle(e.path);
    }
  }
}

// A file handle for a path the main process has already approved (e.g. a
// file opened from Explorer's "Open with" menu). Same surface as the
// handles showOpenFilePicker returns, so importStitchgrid/saveStitchgrid treat
// it exactly like a file picked in File → Open.
export function nativeFileHandleFromPath(path) {
  if (!native?.isElectron) return null;
  return new NativeFileHandle(path);
}

export function installElectronFsShim() {
  if (!native?.isElectron) return;

  window.showOpenFilePicker = async (opts = {}) => {
    const paths = await native.showOpenDialog({ types: opts.types, multiple: !!opts.multiple });
    if (!paths || paths.length === 0) throw abortError();
    return paths.map((p) => new NativeFileHandle(p));
  };

  window.showSaveFilePicker = async (opts = {}) => {
    const path = await native.showSaveDialog({ suggestedName: opts.suggestedName, types: opts.types });
    if (!path) throw abortError();
    return new NativeFileHandle(path);
  };

  window.showDirectoryPicker = async () => {
    const path = await native.showDirectoryDialog();
    if (!path) throw abortError();
    return new NativeDirectoryHandle(path);
  };
}
