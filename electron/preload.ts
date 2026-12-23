import { contextBridge, ipcRenderer } from 'electron';

export interface HexveilDesktopApi {
  setClickThrough: (locked: boolean) => void;
  toggleOverlay: () => void;
  getGameWindowSourceId: () => Promise<string | null>;
  onGameStatus: (cb: (payload: { inGame: boolean; stage?: string | null }) => void) => () => void;
  onTriggerScan: (cb: () => void) => () => void;
}

const api: HexveilDesktopApi = {
  setClickThrough: (locked: boolean) => {
    ipcRenderer.send('hexveil:click-through', locked);
  },
  toggleOverlay: () => {
    ipcRenderer.send('hexveil:toggle-overlay');
  },
  getGameWindowSourceId: () => ipcRenderer.invoke('hexveil:get-game-source'),
  onGameStatus: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { inGame: boolean; stage?: string | null }) => {
      cb(payload);
    };
    ipcRenderer.on('hexveil:game-status', handler);
    return () => ipcRenderer.removeListener('hexveil:game-status', handler);
  },
  onTriggerScan: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('hexveil:trigger-scan', handler);
    return () => ipcRenderer.removeListener('hexveil:trigger-scan', handler);
  },
};

contextBridge.exposeInMainWorld('hexveilDesktop', api);
