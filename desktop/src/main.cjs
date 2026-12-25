// The window, the local file server and the updater. The interface itself is in dist, built from app/Main.dc.html.
const { app, BrowserWindow, ipcMain, net, protocol, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
require('../dist/guides.cjs');
require('../dist/explainer.cjs');

const ROOT = path.join(__dirname, '..', 'dist');
const HOME = 'app://orbwright/index.html';
const EVERY = 4 * 60 * 60 * 1000;
let win = null;
let update = { step: 'none' };

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const say = next => {
  update = next;
  win?.webContents.send('update', update);
};

function openWindow() {
  win = new BrowserWindow({
    width: 1440, height: 960, minWidth: 420, minHeight: 560,
    title: 'Orbwright', backgroundColor: '#0B0807', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // Guides and sources open in the normal browser. The app window never leaves the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('closed', () => { win = null; app.quit(); });
  win.loadURL(HOME);
}

// A new version is only downloaded after the player presses Update.
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.on('update-available', info => say({ step: 'ready', version: info.version }));
autoUpdater.on('download-progress', p => say({ ...update, step: 'loading', percent: Math.round(p.percent) }));
autoUpdater.on('update-downloaded', () => {
  say({ ...update, step: 'installing' });
  setTimeout(() => autoUpdater.quitAndInstall(true, true), 800);
});

async function check() {
  if (!app.isPackaged || update.step === 'loading' || update.step === 'installing') return;
  // Being offline or having no release yet is normal, so it is only written to the log.
  try { await autoUpdater.checkForUpdates(); } catch (error) { console.error('Update check:', error.message); }
}

ipcMain.handle('update:state', () => update);
ipcMain.handle('update:install', async () => {
  if (update.step !== 'ready' && update.step !== 'failed') return;
  say({ ...update, step: 'loading', percent: 0 });
  try { await autoUpdater.downloadUpdate(); } catch (error) {
    console.error('Update download:', error.message);
    say({ ...update, step: 'failed' });
  }
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('app', request => {
      const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(request.url).pathname)));
      if (!file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    openWindow();
    check();
    setInterval(check, EVERY);
  });
  app.on('window-all-closed', () => app.quit());
}
