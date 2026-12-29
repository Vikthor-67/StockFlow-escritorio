const { app, BrowserWindow } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { autoUpdater } = require('electron-updater');
const { ipcMain } = require('electron');

function writeStartupLog(message, details = '') {
  const logPath = path.join(app.getPath('userData'), 'startup.log');
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${message} ${JSON.stringify(details)}\n`);
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function startAppServer() {
  const root = path.join(
    app.isPackaged ? process.resourcesPath : path.join(__dirname, '..'),
    'dist',
  );

  const server = http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }

    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const filePath = path.resolve(root, relativePath);
    writeStartupLog('HTTP request', { pathname, filePath });
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }

    fs.readFile(filePath, (error, content) => {
      if (error) {
        writeStartupLog('Static file missing', { filePath, error: error.message });
        response.writeHead(404).end('Not found');
        return;
      }
      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filePath)] || 'application/octet-stream',
      });
      response.end(content);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function createWindow(port) {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    title: 'StockFlow',
    autoHideMenuBar: true,
    backgroundColor: '#0F172A',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    writeStartupLog('Page load failed', { errorCode, errorDescription, validatedURL });
  });
  window.webContents.on('console-message', (_event, details) => {
    if (details.level >= 2) writeStartupLog('Renderer console error', { message: details.message, source: details.sourceId, line: details.lineNumber });
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    writeStartupLog('Renderer stopped', details);
  });
  void window.loadURL(`http://127.0.0.1:${port}/`);
  return window;
}

let mainWindow;
let updateStatus = { status: 'none', message: '', percent: 0 };
let updateDownloaded = false;

function sendUpdateStatus(status, message, percent = 0) {
  updateStatus = { status, message, percent };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('stockflow:update-status', updateStatus);
  }
}

async function checkForUpdates() {
  if (!app.isPackaged) return;
  writeStartupLog('Checking for updates');
  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    writeStartupLog('Update check failed', { message: error.message });
    sendUpdateStatus('error', 'No se pudo buscar actualizaciones. Intenta de nuevo.');
  }
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on('checking-for-update', () => {
  writeStartupLog('Updater checking');
  sendUpdateStatus('checking', 'Buscando actualizaciones...');
});
autoUpdater.on('update-available', (info) => {
  writeStartupLog('Update available', { version: info.version });
  sendUpdateStatus('available', 'Hay una actualización (' + info.version + ') disponible.');
});
autoUpdater.on('update-not-available', (info) => {
  writeStartupLog('No update available', { version: info.version });
  sendUpdateStatus('none', '');
});
autoUpdater.on('download-progress', (progress) => {
  const percent = Math.round(progress.percent);
  sendUpdateStatus('downloading', 'Descargando actualización: ' + percent + '%', percent);
});
autoUpdater.on('update-downloaded', (info) => {
  updateDownloaded = true;
  writeStartupLog('Update downloaded; restarting to install', { version: info.version });
  sendUpdateStatus('installing', 'Descarga completa. StockFlow se reiniciará para instalar la actualización.');
  setTimeout(() => autoUpdater.quitAndInstall(false, true), 1500);
});
autoUpdater.on('error', (error) => {
  writeStartupLog('Updater error', { message: error.message });
  sendUpdateStatus('error', 'No se pudo buscar o descargar la actualización. Intenta de nuevo.');
});

ipcMain.handle('stockflow:get-update-status', () => updateStatus);
ipcMain.on('stockflow:login-success', () => {
  void checkForUpdates();
});
ipcMain.on('stockflow:check-updates', () => {
  void checkForUpdates();
});
ipcMain.on('stockflow:download-update', () => {
  if (updateStatus.status !== 'available') return;
  writeStartupLog('User started update download');
  sendUpdateStatus('downloading', 'Iniciando descarga...', 0);
  void autoUpdater.downloadUpdate().catch((error) => {
    writeStartupLog('Update download failed', { message: error.message });
    sendUpdateStatus('error', 'No se pudo descargar la actualización. Intenta de nuevo.');
  });
});

app.whenReady().then(async () => {
  writeStartupLog('Application starting');
  const { port } = await startAppServer();
  writeStartupLog('Local server started', { port });
  mainWindow = createWindow(port);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(port);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
