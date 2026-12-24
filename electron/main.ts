import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  screen,
} from 'electron';
import path from 'node:path';
import { inspectRiotSession } from './gameBridge.js';

let academyWin: BrowserWindow | null = null;
let overlayWin: BrowserWindow | null = null;
let clickThroughLocked = false;
let pollTimer: NodeJS.Timeout | null = null;

const DEV_URL = process.env.HEXVEIL_DEV_URL || 'http://localhost:5173';
const IS_DEV = process.env.NODE_ENV === 'development' || Boolean(process.env.HEXVEIL_DEV_URL);

function loadAppUrl(win: BrowserWindow, mode: 'academy' | 'overlay') {
  const query = mode === 'overlay' ? '?mode=overlay' : '';
  if (IS_DEV) {
    void win.loadURL(`${DEV_URL}/${query}`);
  } else {
    void win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      search: query,
    });
  }
}

function createAcademyWindow() {
  academyWin = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'HEXVEIL — TFT Set 19 Companion',
    backgroundColor: '#060a12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadAppUrl(academyWin, 'academy');
  academyWin.on('closed', () => {
    academyWin = null;
  });
}

function createOverlayWindow() {
  const primary = screen.getPrimaryDisplay();
  const { x, y, width, height } = primary.bounds;

  overlayWin = new BrowserWindow({
    x,
    y,
    width,
    height,
    title: 'HEXVEIL Overlay',
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Stay above borderless fullscreen TFT on Windows & macOS
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  loadAppUrl(overlayWin, 'overlay');

  overlayWin.on('closed', () => {
    overlayWin = null;
  });
}

function toggleOverlayVisibility() {
  if (!overlayWin) {
    createOverlayWindow();
    return;
  }
  if (overlayWin.isVisible()) overlayWin.hide();
  else overlayWin.showInactive();
}

function setClickThrough(locked: boolean) {
  clickThroughLocked = locked;
  if (!overlayWin) return;
  overlayWin.setIgnoreMouseEvents(locked, { forward: true });
}

function startRiotWatcher() {
  let wasInGame = false;
  pollTimer = setInterval(async () => {
    const status = await inspectRiotSession();
    const payload = { inGame: status.inGame, stage: status.estimatedStage };
    academyWin?.webContents.send('hexveil:game-status', payload);
    overlayWin?.webContents.send('hexveil:game-status', payload);

    // Auto-surface overlay when a TFT match starts
    if (status.inGame && !wasInGame) {
      if (!overlayWin) createOverlayWindow();
      overlayWin?.showInactive();
    }

    // Auto-trigger post-match coaching summary when a live TFT match ends
    if (!status.inGame && wasInGame) {
      academyWin?.webContents.send('hexveil:match-ended', {
        endedAt: new Date().toISOString(),
        lastStage: status.estimatedStage,
      });
      overlayWin?.webContents.send('hexveil:match-ended', {
        endedAt: new Date().toISOString(),
        lastStage: status.estimatedStage,
      });
      academyWin?.show();
    }
    wasInGame = status.inGame;
  }, 3500);
}

app.whenReady().then(() => {
  createAcademyWindow();
  createOverlayWindow();
  startRiotWatcher();

  // Global in-game hotkeys
  globalShortcut.register('CommandOrControl+Shift+O', () => {
    toggleOverlayVisibility();
  });

  globalShortcut.register('CommandOrControl+Shift+L', () => {
    setClickThrough(!clickThroughLocked);
  });

  globalShortcut.register('CommandOrControl+Shift+S', () => {
    overlayWin?.webContents.send('hexveil:trigger-scan');
    academyWin?.webContents.send('hexveil:trigger-scan');
  });

  ipcMain.on('hexveil:click-through', (_event, locked: boolean) => {
    setClickThrough(Boolean(locked));
  });

  ipcMain.on('hexveil:toggle-overlay', () => {
    toggleOverlayVisibility();
  });

  ipcMain.handle('hexveil:get-game-source', async () => {
    const sources = await desktopCapturer.getSources({ types: ['window', 'screen'] });
    const tftWin = sources.find((s) =>
      /league of legends|teamfight tactics|tft/i.test(s.name)
    );
    return tftWin?.id ?? sources[0]?.id ?? null;
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (pollTimer) clearInterval(pollTimer);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
