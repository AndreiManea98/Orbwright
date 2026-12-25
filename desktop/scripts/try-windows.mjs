// Installs the new installer silently, opens the app and checks that its first page appears.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const setup = readdirSync('release').find(name => /^Orbwright-Setup-.*\.exe$/.test(name));
execFileSync(join('release', setup), ['/S'], { stdio: 'inherit' });

const programs = join(process.env.LOCALAPPDATA, 'Programs');
const folder = readdirSync(programs).find(name => existsSync(join(programs, name, 'Orbwright.exe')));
if (!folder) throw new Error(`Orbwright.exe is not in ${programs}`);
console.log(`Installed in ${join(programs, folder)}`);

const app = spawn(join(programs, folder, 'Orbwright.exe'), ['--remote-debugging-port=9333'], { stdio: 'inherit' });
let page;
for (let tries = 0; tries < 40 && !page; tries++) {
  await wait(1000);
  const pages = await fetch('http://127.0.0.1:9333/json').then(reply => reply.json(), () => []);
  page = pages.find(item => item.type === 'page');
}
if (!page) throw new Error('The app did not open a window.');
await wait(4000);

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let last = 0;
const ask = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++last;
  socket.addEventListener('message', function answer({ data }) {
    const reply = JSON.parse(data);
    if (reply.id !== id) return;
    socket.removeEventListener('message', answer);
    if (reply.error) reject(new Error(reply.error.message)); else resolve(reply.result);
  });
  socket.send(JSON.stringify({ id, method, params }));
});
const text = (await ask('Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true })).result.value;
writeFileSync('release/started.png', Buffer.from((await ask('Page.captureScreenshot')).data, 'base64'));
socket.close();
app.kill();
if (!text.includes('My build')) throw new Error(`The first page looks wrong: ${text.slice(0, 300)}`);
console.log('The app installed and opened.');
process.exit(0);
