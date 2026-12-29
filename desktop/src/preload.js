const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('silvermakerDesktop', {
  toggleAlwaysOnTop: () => ipcRenderer.invoke('desktop:toggle-top'),
  toggleBridge: () => ipcRenderer.invoke('desktop:toggle-bridge'),
  reloadSite: () => ipcRenderer.invoke('desktop:reload'),
  getStatus: () => ipcRenderer.invoke('desktop:status'),
  onStatusChange: (cb) => {
    ipcRenderer.on('desktop:status-update', (_evt, payload) => cb(payload));
  },
});
