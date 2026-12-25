// Turns the design (app/Main.dc.html) into the app's interface in dist.
import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { readTemplate, splitDesign } from './template.mjs';

const at = path => new URL(`../${path}`, import.meta.url);
const settings = JSON.parse(await readFile(at('app/settings.json'), 'utf8'));
const design = splitDesign(await readFile(at('app/Main.dc.html'), 'utf8'));

const swap = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`Expected exactly one: ${from}`);
  return text.replace(from, () => to);
};
let { template, script } = design;
script = script.replace(/\/\* feed start \*\/[\s\S]*?\/\* feed end \*\//, 'window.ORBWRIGHT_NEWS');
if (!script.includes('window.ORBWRIGHT_NEWS')) throw new Error('The design has no news feed.');
template = swap(template, "This prototype is updated when a daily check finds something new. The finished app gets the news by itself.", 'The app looks for newer news each time it starts.');
script = swap(script, 'that this prototype knows', 'that the app knows');
script = swap(script, 'This prototype forgets your gear when you close it. The finished app saves it on your computer.', 'Your gear could not be saved on this computer.');
script = swap(script, 'are not in this prototype yet', 'are not in the app yet');

const files = await readdir(at('app/assets'));
script = script.replace(/\/_blob\/([a-z0-9]+)/g, (all, id) => {
  const file = files.find(name => name.startsWith(id));
  if (!file) throw new Error(`The file for ${all} is missing from app/assets.`);
  return `assets/${file}`;
});

await rm(at('dist'), { recursive: true, force: true });
await mkdir(at('dist'));
await cp(at('app/assets'), at('dist/assets'), { recursive: true });
await cp(at('../server/public/news.json'), at('dist/news.json'));
await writeFile(at('src/app.generated.js'), `import { DCLogic, mount } from './runtime.js';
${script}
mount(Component, ${JSON.stringify(readTemplate(template))}, document.getElementById('app'));
`);
await build({
  entryPoints: { start: 'src/start.js', app: 'src/app.generated.js' }, absWorkingDir: at('.').pathname.replace(/^\/([A-Z]:)/, '$1'),
  outdir: 'dist', bundle: true, format: 'esm', target: 'chrome130', external: ['./app.js'], minifySyntax: true,
  define: { NEWS_URL: JSON.stringify(settings.newsUrl) }, loader: { '.woff2': 'file', '.woff': 'empty' }, assetNames: 'fonts/[name]', logLevel: 'warning',
});
await build({
  entryPoints: ['src/guides.js', 'src/explainer.js'], absWorkingDir: at('.').pathname.replace(/^\/([A-Z]:)/, '$1'),
  outdir: 'dist', outExtension: { '.js': '.cjs' }, bundle: true, platform: 'node', format: 'cjs', external: ['electron'], logLevel: 'warning',
});
const news = settings.newsUrl ? ` ${new URL(settings.newsUrl).origin}` : '';
await writeFile(at('dist/index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'${news}">
<title>Orbwright</title>
<link rel="stylesheet" href="start.css">
<style>${design.style}
:root{color-scheme:dark}
#update{position:sticky;top:0;z-index:9;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;padding:10px 24px;background:#D8B978;color:#1A1108;font:500 17px/1.5 'Alegreya Sans','Segoe UI',sans-serif}
#update[hidden]{display:none}
#update button{min-height:44px;border:0;border-radius:2px;padding:0 18px;background:#1A1108;color:#F0DDB4;font-weight:600}
#update button.quiet{background:transparent;color:#1A1108}
</style>
</head>
<body>
<div id="update" role="status" hidden></div>
<div id="app"></div>
<script type="module" src="start.js"></script>
</body>
</html>
`);
console.log('Built the interface.');
