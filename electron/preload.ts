import { contextBridge, ipcRenderer } from 'electron';

export interface DesktopCaptureSource {
  id: string;
  name: string;
  isTft: boolean;
  kind: 'window' | 'screen';
}

export interface DesktopOverlayStatus {
  visible: boolean;
  hardLocked: boolean;
}

export interface HexveilDesktopApi {
  platform: string;
  setClickThrough: (locked: boolean) => void;
  setHardLock: (locked: boolean) => void;
  toggleOverlay: () => void;
  showOverlay: () => void;
  hideOverlay: () => void;
  showAcademy: () => void;
  getOverlayStatus: () => Promise<DesktopOverlayStatus>;
  getGameWindowSourceId: () => Promise<string | null>;
  listCaptureSources: () => Promise<DesktopCaptureSource[]>;
  selectCaptureSource: (sourceId: string | null) => Promise<void>;
  syncGameState: (stateJson: string) => void;
  syncDesign: (design: string) => void;
  onGameStateSynced: (cb: (stateJson: string) => void) => () => void;
  onDesignSynced: (cb: (design: string) => void) => () => void;
  onOverlayStatus: (cb: (status: DesktopOverlayStatus) => void) => () => void;
  onGameStatus: (cb: (payload: { inGame: boolean; stage?: string | null }) => void) => () => void;
  onTriggerScan: (cb: () => void) => () => void;
  onMatchEnded: (cb: (payload: { endedAt: string; lastStage?: string | null }) => void) => () => void;
}

const api: HexveilDesktopApi = {
  platform: process.platform,
  setClickThrough: (locked: boolean) => {
    ipcRenderer.send('hexveil:pointer-passthrough', locked);
  },
  setHardLock: (locked: boolean) => {
    ipcRenderer.send('hexveil:hard-lock', locked);
  },
  toggleOverlay: () => {
    ipcRenderer.send('hexveil:toggle-overlay');
  },
  showOverlay: () => {
    ipcRenderer.send('hexveil:set-overlay-visible', true);
  },
  hideOverlay: () => {
    ipcRenderer.send('hexveil:set-overlay-visible', false);
  },
  showAcademy: () => {
    ipcRenderer.send('hexveil:show-academy');
  },
  getOverlayStatus: () => ipcRenderer.invoke('hexveil:get-overlay-status'),
  getGameWindowSourceId: () => ipcRenderer.invoke('hexveil:get-game-source'),
  listCaptureSources: () => ipcRenderer.invoke('hexveil:list-capture-sources'),
  selectCaptureSource: (sourceId: string | null) =>
    ipcRenderer.invoke('hexveil:select-capture-source', sourceId),
  syncGameState: (stateJson: string) => {
    ipcRenderer.send('hexveil:sync-state', stateJson);
  },
  syncDesign: (design: string) => {
    ipcRenderer.send('hexveil:sync-design', design);
  },
  onGameStateSynced: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, stateJson: string) => cb(stateJson);
    ipcRenderer.on('hexveil:state-updated', handler);
    return () => ipcRenderer.removeListener('hexveil:state-updated', handler);
  },
  onDesignSynced: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, design: string) => cb(design);
    ipcRenderer.on('hexveil:design-updated', handler);
    return () => ipcRenderer.removeListener('hexveil:design-updated', handler);
  },
  onOverlayStatus: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, status: DesktopOverlayStatus) => cb(status);
    ipcRenderer.on('hexveil:overlay-status', handler);
    return () => ipcRenderer.removeListener('hexveil:overlay-status', handler);
  },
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
  onMatchEnded: (cb) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { endedAt: string; lastStage?: string | null }
    ) => {
      cb(payload);
    };
    ipcRenderer.on('hexveil:match-ended', handler);
    return () => ipcRenderer.removeListener('hexveil:match-ended', handler);
  },
};

contextBridge.exposeInMainWorld('hexveilDesktop', api);
