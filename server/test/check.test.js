import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { check, newLines, parts } from '../src/check.js';
import { extract } from '../src/extract.js';
import { allowed, readPage, toLines, updatedOn } from '../src/page.js';
import { problem } from '../src/verify.js';

const NOTES = `<html><head><title>Notes</title><script>var x = "Eclipse 999"</script></head><body>
<h2>1.0.2, 2 January 2027</h2><ul>
<li>Shadow Assault now deals 120&ndash;240% of Attack Damage, from 100&ndash;200%.</li>
<li>Fixed a bug where <b>Eclipse</b> could lose Glory when you changed areas.</li></ul>
<h2>1.0.1, 23 December 2026</h2><ul><li>Reaper's Touch now lasts 15 seconds, up from 10.</li></ul>
<p>Older notes are kept here so that this page is long enough to look like a real one to the checker.</p></body></html>`;
const good = {
  patch: '1.0.2', date: '2027-01-02', names: ['Shadow Assault'], ascendancy: '', kind: 'up', title: 'Shadow Assault hits harder',
  text: 'It deals more damage.', numbers: '100-200% to 120-240% of Attack Damage', quote: 'Shadow Assault now deals 120–240% of Attack Damage, from 100–200%.',
};
const fix = { ...good, names: ['Eclipse'], kind: 'fix', title: 'Eclipse keeps its Glory', text: 'Changing areas no longer costs you Glory.', numbers: '', quote: 'Fixed a bug where Eclipse could lose Glory when you changed areas.' };
const now = new Date('2027-01-03T10:00:00Z');
const empty = () => ({ state: { seen: {}, guidesRead: '' }, news: { checked: '', patch: '', sources: [], guides: {}, changes: [] } });

let server, base, robots, page, replies, asked;
before(async () => {
  server = createServer((req, res) => {
    if (req.url === '/robots.txt') return res.writeHead(robots ? 200 : 404).end(robots);
    if (req.url.startsWith('/v1/messages')) {
      let body = '';
      req.on('data', (d) => (body += d)).on('end', () => {
        asked.push({ body: JSON.parse(body), beta: req.headers['anthropic-beta'] });
        res.writeHead(200, { 'content-type': 'application/json' });
        const r = replies.shift();
        res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: r.stop ?? 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, content: r.stop ? [] : [{ type: 'text', text: JSON.stringify({ changes: r }) }] }));
      });
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const run = (from, extra = {}) =>
  check({ config: { patchPages: [{ name: 'Test', url: base + '/notes' }], guides: [] }, now, readPage, extract: (t) => extract(t, new Anthropic({ apiKey: 'test', baseURL: base, maxRetries: 0 })), log: () => {}, ...from, ...extra });
const reset = () => { robots = ''; page = NOTES; replies = []; asked = []; };

test('a new patch is read, checked and saved, and is not read twice', async () => {
  reset();
  replies = [[good, fix]];
  const one = await run(empty());
  assert.equal(one.added, 2);
  assert.equal(one.news.patch, '1.0.2');
  assert.deepEqual(one.news.changes[0].sources, [base + '/notes']);
  assert.equal('quote' in one.news.changes[0], false);
  assert.equal(asked[0].body.model, 'claude-opus-5-6');
  assert.equal(asked[0].body.fallbacks, 'default');
  assert.match(asked[0].beta, /server-side-fallback/);
  assert.doesNotMatch(asked[0].body.messages[0].content, /999/);

  const two = await run(one);
  assert.equal(two.added, 0);
  assert.equal(asked.length, 1);

  page = NOTES.replace('</ul>', '<li>Duplicity now lasts 9 seconds, up from 7 seconds, at every gem level.</li></ul>');
  replies = [[{ ...good, names: ['Duplicity'], title: 'Duplicity lasts longer', numbers: '7 to 9 seconds', quote: 'Duplicity now lasts 9 seconds, up from 7 seconds' }]];
  const three = await run(two);
  assert.equal(three.added, 1);
  const sent = asked[1].body.messages[0].content;
  assert.match(sent, /1\.0\.2, 2 January 2027\nDuplicity/);
  assert.doesNotMatch(sent, /Reaper/);
});

test('made-up numbers, quotes, names and dates are left out', async () => {
  const lines = toLines(NOTES).join('\n');
  assert.equal(problem(good, lines, '2027-01-03'), null);
  assert.match(problem({ ...good, numbers: '100% to 250%' }, lines, '2027-01-03'), /250/);
  assert.match(problem({ ...good, text: 'A 20% increase.' }, lines, '2027-01-03'), /20/);
  assert.match(problem({ ...good, quote: 'Shadow Assault was deleted.' }, lines, '2027-01-03'), /quote/);
  assert.match(problem({ ...good, names: ['Fireball'] }, lines, '2027-01-03'), /name/);
  assert.match(problem({ ...good, names: [] }, lines, '2027-01-03'), /name/);
  assert.match(problem({ ...good, date: '2027-02-01' }, lines, '2027-01-03'), /date/);
  assert.match(problem({ ...good, patch: '1.4.0' }, lines, '2027-01-03'), /patch/);
});

test('a failed answer keeps the old news and is tried again', async () => {
  for (const stop of ['refusal', 'max_tokens', 'schema_enforcement_failed']) {
    reset();
    replies = [{ stop }];
    const from = { ...empty(), news: { ...empty().news, checked: 'before', patch: '1.0.1' } };
    const result = await run(from);
    assert.equal(result.ok, false);
    assert.equal(result.news.checked, 'before');
    assert.deepEqual(result.state.seen, {});
    replies = [[good]];
    assert.equal((await run(result)).added, 1);
  }
});

test('the same change from a second page only adds a source', async () => {
  reset();
  replies = [[good], [{ ...good, kind: 'mix' }]];
  const result = await run(empty(), { config: { patchPages: [{ name: 'A', url: base + '/a' }, { name: 'B', url: base + '/b' }], guides: [] } });
  assert.equal(result.news.changes.length, 1);
  assert.deepEqual(result.news.changes[0].sources, [base + '/a', base + '/b']);
});

test('robots.txt is followed', async () => {
  reset();
  robots = 'User-agent: *\nDisallow: /notes';
  const result = await run(empty());
  assert.equal(result.ok, false);
  assert.equal(asked.length, 0);
  assert.equal(allowed('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/b/c'), true);
  assert.equal(allowed('User-agent: *\nDisallow: /*.pdf$', '/x.pdf'), false);
  assert.equal(allowed('User-agent: other\nDisallow: /', '/x'), true);
  assert.equal(allowed('User-agent: *\nDisallow:', '/x'), true);
});

test('a page that needs a browser is reported, not trusted', async () => {
  reset();
  page = '<p>This site needs JavaScript.</p>';
  assert.equal((await run(empty())).ok, false);
});

test('guide dates are read once a day', async () => {
  reset();
  replies = [[]];
  let reads = 0;
  const readBoth = async (url) => (url.endsWith('/guide') ? (reads++, '<script>{"dateModified":"2026-12-16T10:00:00Z"}</script>') : NOTES);
  const config = { patchPages: [{ name: 'Test', url: base + '/notes' }], guides: [{ id: 'eclipse', url: base + '/guide' }] };
  const one = await run(empty(), { config, readPage: readBoth });
  assert.equal(one.news.guides.eclipse, '2026-12-16');
  await run(one, { config, readPage: readBoth });
  assert.equal(reads, 1);
  assert.equal(updatedOn('<meta property="article:modified_time" content="2027-01-02T00:00">'), '2027-01-02');
  assert.equal(updatedOn('<p>nothing</p>'), null);
});

test('long notes are split without losing a line', () => {
  const lines = Array.from({ length: 900 }, (_, i) => `Line ${i} is about a skill change`);
  const cut = parts(lines, 5000);
  assert.ok(cut.length > 1);
  assert.equal(cut.join(''), lines.join('\n') + '\n');
  assert.deepEqual(newLines(['1.0.1 notes', 'a new line'], new Set()), ['1.0.1 notes', 'a new line']);
});
