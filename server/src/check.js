// One check: read the pages, let the AI explain only what is new, and save the result.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extract as ask } from './extract.js';
import { readPage as read, toLines, updatedOn } from './page.js';
import { keyOf, problem } from './verify.js';

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const PART = 12_000; // characters sent to the AI at a time

// Splits long text between lines. Nothing is cut off.
export function parts(lines, size = PART) {
  const out = [];
  let part = '';
  for (const line of lines) {
    if (part && part.length + line.length > size) {
      out.push(part);
      part = '';
    }
    part += line + '\n';
  }
  return part ? [...out, part] : out;
}

const names = (c) => c.names.map((n) => n.toLowerCase());
const samePatch = (a, b) => a.patch.trim().toLowerCase() === b.patch.trim().toLowerCase();
const worthReading = (lines) => /\d|now|no longer|fixed|increas|reduc|chang/i.test(lines.join(' ')) && lines.join('').length > 60;

// Keeps the heading above each new line, so the AI can tell which patch it belongs to.
export function newLines(lines, seen) {
  const out = [];
  let heading = '';
  let given = '';
  for (const line of lines) {
    const isHeading = /\b\d+\.\d+\.\d+[a-z]?\b/.test(line) && line.length < 120;
    if (isHeading) heading = line;
    if (seen.has(hash(line))) continue;
    if (heading && heading !== given && !isHeading) out.push(heading);
    if (heading) given = heading;
    out.push(line);
  }
  return out;
}

export async function check({ config, state, news, now = new Date(), readPage = read, extract = ask, log = console.log }) {
  const today = now.toISOString().slice(0, 10);
  const changes = [...news.changes];
  const byKey = new Map(changes.map((c) => [keyOf(c), c]));
  const seen = { ...state.seen };
  const guides = { ...news.guides };
  const sources = [];
  let added = 0;

  for (const { name, url } of config.patchPages) {
    const before = [...changes];
    try {
      const lines = toLines(await readPage(url));
      const text = lines.join('\n');
      if (text.length < 200) throw new Error('the page has almost no text, so it may need a browser');
      const fresh = newLines(lines, new Set(seen[url] ?? []));
      if (worthReading(fresh)) {
        for (const part of parts(fresh)) {
          for (const { quote, ...change } of await extract(part)) {
            const why = problem({ ...change, quote }, text, today);
            if (why) {
              log(`left out "${change.title}": ${why}`);
              continue;
            }
            // The same change from an earlier check or another page. Only its source is new.
            const same = before.find((c) => samePatch(c, change) && c.names.some((n) => names(change).includes(n.toLowerCase())));
            if (same) {
              if (!same.sources.includes(url)) same.sources.push(url);
              continue;
            }
            if (byKey.has(keyOf(change))) continue;
            const item = { id: hash(keyOf(change)), ...change, sources: [url] };
            changes.push(item);
            byKey.set(keyOf(item), item);
            added++;
          }
        }
      }
      // Saved only after every part worked, so a failed run is tried again next time.
      seen[url] = [...new Set(lines.map(hash))];
      sources.push({ name, url, ok: true });
    } catch (error) {
      log(`${name}: ${error.message}`);
      sources.push({ name, url, ok: false });
    }
  }

  // Guide dates change rarely, so they are read once a day.
  if (state.guidesRead !== today) {
    for (const { id, url } of config.guides) {
      try {
        const date = updatedOn(await readPage(url));
        if (date) guides[id] = date;
      } catch (error) {
        log(`guide ${id}: ${error.message}`);
      }
    }
  }

  changes.sort((a, b) => b.date.localeCompare(a.date));
  const ok = sources.some((s) => s.ok);
  return {
    added,
    ok,
    news: { checked: ok ? now.toISOString() : news.checked, ...(added ? { patch: changes[0].patch, patchDate: changes[0].date } : { patch: news.patch, patchDate: news.patchDate }), sources, guides, changes },
    state: { seen, guidesRead: today },
  };
}

const here = (p) => new URL('../' + p, import.meta.url);
const load = async (p) => JSON.parse(await readFile(here(p), 'utf8'));
const save = (p, value) => writeFile(here(p), JSON.stringify(value, null, 1) + '\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await check({ config: await load('config.json'), state: await load('state.json'), news: await load('public/news.json') });
  await save('public/news.json', result.news);
  await save('state.json', result.state);
  console.log(`${result.added} new changes. Latest patch: ${result.news.patch}.`);
  if (!result.ok) {
    console.error('No patch page could be read.');
    process.exitCode = 1;
  }
}
