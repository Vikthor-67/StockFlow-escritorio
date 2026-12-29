const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stockflowDesktop', {
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('stockflow:update-status', listener);
    return () => ipcRenderer.removeListener('stockflow:update-status', listener);
  },
  getUpdateStatus: () => ipcRenderer.invoke('stockflow:get-update-status'),
  notifyLoginSuccess: () => ipcRenderer.send('stockflow:login-success'),
  checkForUpdates: () => ipcRenderer.send('stockflow:check-updates'),
  downloadUpdate: () => ipcRenderer.send('stockflow:download-update'),
});
