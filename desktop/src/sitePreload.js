const { contextBridge, ipcRenderer } = require('electron');

/** Exposto ao site SilverMaker apenas quando aberto dentro do Aplicativo Desktop. */
contextBridge.exposeInMainWorld('silvermakerDesktopApp', {
  isDesktopApp: true,
  getUpdateState: () => ipcRenderer.invoke('app:update-state'),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  installUpdate: () => ipcRenderer.invoke('app:install-update'),
  onUpdateState: (cb) => {
    const listener = (_evt, payload) => cb(payload);
    ipcRenderer.on('app:update-state-changed', listener);
    return () => ipcRenderer.removeListener('app:update-state-changed', listener);
  },
});
