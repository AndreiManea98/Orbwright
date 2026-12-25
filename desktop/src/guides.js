// Reads a build guide when the player pastes its link.
import { BrowserWindow, ipcMain, session } from 'electron';
import { readPage, toLines } from '../../server/src/page.js';

// These sites don't allow programs to read them, so the player opens the page and hands it over.
const PEOPLE_ONLY = ['mobalytics.gg', 'maxroll.gg'];
const SHORTEST = 1500;
let visit = null;

const address = value => {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Only https links can be read.');
  return url;
};
const peopleOnly = url => PEOPLE_ONLY.some(site => url.hostname === site || url.hostname.endsWith(`.${site}`));

async function fetchGuide(url) {
  const html = await readPage(url.href);
  const text = toLines(html).join('\n');
  const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (text.length < SHORTEST) throw new Error('The page needs a browser.');
  return { step: 'done', auto: true, text, title: heading ? toLines(heading[1]).join(' ') : '' };
}

function openGuide(url, parent) {
  closeGuide();
  const guest = session.fromPartition('guide');
  guest.setPermissionRequestHandler((contents, permission, answer) => answer(false));
  guest.on('will-download', event => event.preventDefault());
  const page = new BrowserWindow({
    width: 1100, height: 860, title: 'Your guide', autoHideMenuBar: true,
    webPreferences: { session: guest, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('closed', () => {
    if (visit !== page) return;
    visit = null;
    if (!parent.isDestroyed()) parent.webContents.send('guide:closed');
  });
  visit = page;
  page.loadURL(url.href).catch(error => console.error('Guide:', error.message));
}

function closeGuide() {
  const page = visit;
  visit = null;
  if (page && !page.isDestroyed()) page.destroy();
}

ipcMain.handle('guide:read', async (event, value) => {
  const url = address(value);
  if (!peopleOnly(url)) {
    try { return await fetchGuide(url); } catch (error) { console.error('Guide:', error.message); }
  }
  openGuide(url, BrowserWindow.fromWebContents(event.sender));
  return { step: 'visit' };
});

// The daily check never opens a window.
ipcMain.handle('guide:check', async (event, value) => {
  const url = address(value);
  return peopleOnly(url) ? null : fetchGuide(url).catch(() => null);
});

ipcMain.handle('guide:take', async () => {
  if (!visit) return null;
  const page = await visit.webContents.executeJavaScript(
    "({ text: document.body.innerText, title: (document.querySelector('h1') || {}).innerText || document.title })",
  );
  if (page.text.length >= 400) closeGuide();
  return { ...page, auto: false };
});

ipcMain.handle('guide:close', closeGuide);
