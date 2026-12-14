export const ROWS = 50;
export const COLS = 100;
export const CELL_SIZE = 32;
export const MAX_HISTORY = 50;

// Grid line width (View menu), in screen pixels at any zoom level.
// Exports draw lines at half this value (the old fixed 0.5 at the default 1).
export const GRID_LINE_WIDTH_DEFAULT = 1;
export const GRID_LINE_WIDTH_MIN = 0.5;
export const GRID_LINE_WIDTH_MAX = 4;
export const GRID_LINE_WIDTH_STEP = 0.5;

// Layout of the fixed chrome around the canvas.
export const TOPBAR_HEIGHT = 48;   // top bar (also the window title bar in the Electron app)
export const MODE_BAR_WIDTH = 40;  // vertical mode-button bar on the right, under the top bar

// True only inside the Electron desktop app (see electron/preload.cjs).
export const IS_ELECTRON = typeof window !== "undefined" && !!window.stitchgridNative?.isElectron;
