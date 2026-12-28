const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stockflowDesktop', {
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('stockflow:update-status', listener);
    return () => ipcRenderer.removeListener('stockflow:update-status', listener);
  },
  notifyLoginSuccess: () => ipcRenderer.send('stockflow:login-success'),
  installUpdate: () => ipcRenderer.send('stockflow:install-update'),
});
