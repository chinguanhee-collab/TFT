import {
  app,
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  screen,
  session,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { inspectRiotSession } from './gameBridge.js';

const APP_SCHEME = 'hexveil';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DEV_URL = process.env.HEXVEIL_DEV_URL || 'http://localhost:5173';
const IS_DEV = process.env.NODE_ENV === 'development' || Boolean(process.env.HEXVEIL_DEV_URL);

// Register secure custom protocol before app is ready so Vite ES modules & localStorage
// work cleanly in packaged builds without file:// CORS errors.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

let academyWin: BrowserWindow | null = null;
let overlayWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let hardClickThroughLocked = false;
let pointerPassthrough = true;
let selectedCaptureSourceId: string | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let isQuitting = false;

const TFT_SOURCE_RE = /league of legends|teamfight tactics|\btft\b/i;
const HEXVEIL_SOURCE_RE = /hexveil/i;

function getAppIconPath(): string {
  return path.join(DIST_DIR, 'icon-192.png');
}

function getAppIcon(): Electron.NativeImage {
  const img = nativeImage.createFromPath(getAppIconPath());
  return img.isEmpty() ? nativeImage.createEmpty() : img;
}

function loadAppUrl(win: BrowserWindow, mode: 'academy' | 'overlay') {
  const query = mode === 'overlay' ? '?mode=overlay' : '';
  if (IS_DEV) {
    void win.loadURL(`${DEV_URL}/${query}`);
  } else {
    void win.loadURL(`${APP_SCHEME}://app/index.html${query}`);
  }
}

function broadcastOverlayStatus() {
  const status = {
    visible: Boolean(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()),
    hardLocked: hardClickThroughLocked,
  };
  if (academyWin && !academyWin.isDestroyed()) {
    academyWin.webContents.send('hexveil:overlay-status', status);
  }
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send('hexveil:overlay-status', status);
  }
  refreshTrayMenu();
}

function applyOverlayMouseBehavior() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const ignore = hardClickThroughLocked || pointerPassthrough;
  overlayWin.setIgnoreMouseEvents(ignore, { forward: true });
}

function setHardClickThrough(locked: boolean) {
  hardClickThroughLocked = locked;
  applyOverlayMouseBehavior();
  broadcastOverlayStatus();
}

function setPointerPassthrough(passthrough: boolean) {
  pointerPassthrough = passthrough;
  applyOverlayMouseBehavior();
}

function syncOverlayBoundsToPrimaryDisplay() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay();
  const { x, y, width, height } = primary.bounds;
  overlayWin.setBounds({ x, y, width, height });
}

function createAcademyWindow() {
  if (academyWin && !academyWin.isDestroyed()) {
    if (academyWin.isMinimized()) academyWin.restore();
    academyWin.show();
    academyWin.focus();
    return;
  }

  academyWin = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'HEXVEIL — TFT Set 19 Companion',
    icon: getAppIcon(),
    backgroundColor: '#060a12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  academyWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  loadAppUrl(academyWin, 'academy');

  academyWin.on('closed', () => {
    academyWin = null;
    // Prevent zombie hidden overlay processes when the user closes Companion while overlay is off
    const overlayVisible = Boolean(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible());
    if (!overlayVisible && !isQuitting && process.platform !== 'darwin') {
      isQuitting = true;
      overlayWin?.destroy();
      app.quit();
    }
  });
}

function createOverlayWindow(showImmediately = false) {
  if (overlayWin && !overlayWin.isDestroyed()) {
    if (showImmediately) {
      syncOverlayBoundsToPrimaryDisplay();
      overlayWin.showInactive();
      broadcastOverlayStatus();
    }
    return;
  }

  const primary = screen.getPrimaryDisplay();
  const { x, y, width, height } = primary.bounds;

  overlayWin = new BrowserWindow({
    x,
    y,
    width,
    height,
    title: 'HEXVEIL Overlay',
    icon: getAppIcon(),
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    alwaysOnTop: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Stay above borderless fullscreen TFT on Windows & macOS
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // CRITICAL: Start with click-through enabled so empty transparent pixels NEVER block TFT clicks.
  // Hovering an interactive HUD panel dynamically enables clicking unless hard-locked (Ctrl+Shift+L).
  pointerPassthrough = true;
  applyOverlayMouseBehavior();

  loadAppUrl(overlayWin, 'overlay');

  overlayWin.once('ready-to-show', () => {
    if (showImmediately && overlayWin && !overlayWin.isDestroyed()) {
      syncOverlayBoundsToPrimaryDisplay();
      overlayWin.showInactive();
      broadcastOverlayStatus();
    }
  });

  overlayWin.on('show', broadcastOverlayStatus);
  overlayWin.on('hide', broadcastOverlayStatus);
  overlayWin.on('closed', () => {
    overlayWin = null;
    broadcastOverlayStatus();
  });
}

function setOverlayVisible(visible: boolean) {
  if (visible) {
    if (!overlayWin || overlayWin.isDestroyed()) {
      createOverlayWindow(true);
      return;
    }
    syncOverlayBoundsToPrimaryDisplay();
    overlayWin.showInactive();
    broadcastOverlayStatus();
  } else {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.hide();
    }
    broadcastOverlayStatus();
  }
}

function toggleOverlayVisibility() {
  const isVisible = Boolean(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible());
  setOverlayVisible(!isVisible);
}

function refreshTrayMenu() {
  if (!tray) return;
  const overlayVisible = Boolean(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible());
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open HEXVEIL Companion',
      click: () => createAcademyWindow(),
    },
    { type: 'separator' },
    {
      label: overlayVisible ? 'Hide In-Game Overlay (Ctrl+Shift+O)' : 'Show In-Game Overlay (Ctrl+Shift+O)',
      click: () => toggleOverlayVisibility(),
    },
    {
      label: hardClickThroughLocked
        ? '✓ Click-Through Hard Lock (Ctrl+Shift+L)'
        : 'Click-Through Hard Lock (Ctrl+Shift+L)',
      click: () => setHardClickThrough(!hardClickThroughLocked),
    },
    {
      label: 'Scan TFT Screen (Ctrl+Shift+S)',
      click: () => triggerScanInBestWindow(),
    },
    { type: 'separator' },
    {
      label: 'Quit HEXVEIL',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  try {
    const icon = getAppIcon().resize({ width: 20, height: 20 });
    tray = new Tray(icon);
    tray.setToolTip('HEXVEIL — TFT Set 19 Overlay');
    tray.on('double-click', () => createAcademyWindow());
    refreshTrayMenu();
  } catch {
    // Headless environments without a system tray safely skip tray creation
    tray = null;
  }
}

function triggerScanInBestWindow() {
  if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) {
    overlayWin.webContents.send('hexveil:trigger-scan');
    return;
  }
  if (!academyWin || academyWin.isDestroyed()) {
    createAcademyWindow();
  }
  academyWin?.show();
  academyWin?.webContents.send('hexveil:trigger-scan');
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url);
      let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!relPath || relPath.endsWith('/')) relPath = 'index.html';

      const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const fullPath = path.join(DIST_DIR, safePath);
      if (!fullPath.startsWith(DIST_DIR)) {
        return new Response('Forbidden', { status: 403 });
      }

      const data = await fs.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
          'cache-control': 'no-cache',
        },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

async function getRankedCaptureSources() {
  const sources = await desktopCapturer.getSources({
    types: ['window', 'screen'],
    fetchWindowIcons: false,
  });

  const filtered = sources.filter((s) => !HEXVEIL_SOURCE_RE.test(s.name));
  return filtered
    .map((s) => ({
      source: s,
      id: s.id,
      name: s.name,
      isTft: TFT_SOURCE_RE.test(s.name),
      kind: (s.id.startsWith('screen:') ? 'screen' : 'window') as 'window' | 'screen',
    }))
    .sort((a, b) => {
      if (a.isTft !== b.isTft) return a.isTft ? -1 : 1;
      if (a.kind !== b.kind) return a.kind === 'screen' ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
}

function registerDisplayMediaHandler() {
  // REQUIRED in Electron 20+: enables navigator.mediaDevices.getDisplayMedia() in renderer
  // and automatically selects the TFT / League window (or user-selected monitor/window).
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const ranked = await getRankedCaptureSources();
      const explicit = selectedCaptureSourceId
        ? ranked.find((item) => item.id === selectedCaptureSourceId)
        : undefined;
      const tft = ranked.find((item) => item.isTft);
      const primaryScreen = ranked.find((item) => item.kind === 'screen');
      const chosen = explicit?.source ?? tft?.source ?? primaryScreen?.source ?? ranked[0]?.source;

      if (chosen) {
        callback({ video: chosen });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });
}

function startRiotWatcher() {
  let wasInTft = false;
  pollTimer = setInterval(async () => {
    const status = await inspectRiotSession();
    const payload = { inGame: status.isTftMatch, stage: status.estimatedStage };
    if (academyWin && !academyWin.isDestroyed()) {
      academyWin.webContents.send('hexveil:game-status', payload);
    }
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send('hexveil:game-status', payload);
    }

    // Auto-surface overlay only when an actual TFT match starts (not Summoner's Rift / ARAM)
    if (status.isTftMatch && !wasInTft) {
      setOverlayVisible(true);
    }

    // Auto-trigger post-match coaching summary when a live TFT match ends
    if (!status.isTftMatch && wasInTft) {
      const endPayload = {
        endedAt: new Date().toISOString(),
        lastStage: status.estimatedStage,
      };
      if (academyWin && !academyWin.isDestroyed()) {
        academyWin.webContents.send('hexveil:match-ended', endPayload);
        academyWin.show();
      } else {
        createAcademyWindow();
      }
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.webContents.send('hexveil:match-ended', endPayload);
      }
    }
    wasInTft = status.isTftMatch;
  }, 3500);
}

// Ensure only one HEXVEIL PC instance owns global hotkeys & the transparent overlay
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createAcademyWindow();
  });

  app.whenReady().then(() => {
    if (!IS_DEV) {
      registerAppProtocol();
    }
    registerDisplayMediaHandler();
    createAcademyWindow();
    // Pre-warm overlay window hidden so pressing Ctrl+Shift+O or clicking Overlay ON is instant
    // without ever blocking the user's desktop on launch.
    createOverlayWindow(false);
    createTray();
    startRiotWatcher();

    screen.on('display-metrics-changed', () => {
      syncOverlayBoundsToPrimaryDisplay();
    });

    // Global in-game hotkeys
    globalShortcut.register('CommandOrControl+Shift+O', () => {
      toggleOverlayVisibility();
    });

    globalShortcut.register('CommandOrControl+Shift+L', () => {
      setHardClickThrough(!hardClickThroughLocked);
    });

    globalShortcut.register('CommandOrControl+Shift+S', () => {
      triggerScanInBestWindow();
    });

    ipcMain.on('hexveil:pointer-passthrough', (_event, passthrough: boolean) => {
      setPointerPassthrough(Boolean(passthrough));
    });

    ipcMain.on('hexveil:hard-lock', (_event, locked: boolean) => {
      setHardClickThrough(Boolean(locked));
    });

    ipcMain.on('hexveil:toggle-overlay', () => {
      toggleOverlayVisibility();
    });

    ipcMain.on('hexveil:set-overlay-visible', (_event, visible: boolean) => {
      setOverlayVisible(Boolean(visible));
    });

    ipcMain.on('hexveil:show-academy', () => {
      createAcademyWindow();
    });

    ipcMain.handle('hexveil:get-overlay-status', () => ({
      visible: Boolean(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()),
      hardLocked: hardClickThroughLocked,
    }));

    ipcMain.handle('hexveil:list-capture-sources', async () => {
      const ranked = await getRankedCaptureSources();
      return ranked.map(({ id, name, isTft, kind }) => ({ id, name, isTft, kind }));
    });

    ipcMain.handle('hexveil:select-capture-source', (_event, sourceId: string | null) => {
      selectedCaptureSourceId = sourceId;
    });

    ipcMain.handle('hexveil:get-game-source', async () => {
      const ranked = await getRankedCaptureSources();
      return ranked[0]?.id ?? null;
    });

    // Cross-window state & theme synchronization (Companion <-> Floating Overlay)
    ipcMain.on('hexveil:sync-state', (event, stateJson: string) => {
      const senderId = event.sender.id;
      if (academyWin && !academyWin.isDestroyed() && academyWin.webContents.id !== senderId) {
        academyWin.webContents.send('hexveil:state-updated', stateJson);
      }
      if (overlayWin && !overlayWin.isDestroyed() && overlayWin.webContents.id !== senderId) {
        overlayWin.webContents.send('hexveil:state-updated', stateJson);
      }
    });

    ipcMain.on('hexveil:sync-design', (event, design: string) => {
      const senderId = event.sender.id;
      if (academyWin && !academyWin.isDestroyed() && academyWin.webContents.id !== senderId) {
        academyWin.webContents.send('hexveil:design-updated', design);
      }
      if (overlayWin && !overlayWin.isDestroyed() && overlayWin.webContents.id !== senderId) {
        overlayWin.webContents.send('hexveil:design-updated', design);
      }
    });
  });

  app.on('activate', () => {
    createAcademyWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (pollTimer) clearInterval(pollTimer);
    tray?.destroy();
    tray = null;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
