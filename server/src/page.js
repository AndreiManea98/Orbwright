// Reading pages politely: robots.txt first, then one plain request.
export const AGENT = 'build-update-checker';

// Follows the robots.txt rules that apply to every robot, or to this one by name.
export function allowed(robots, path) {
  const groups = [];
  let group = null;
  let inRules = false;
  for (const raw of robots.split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    const match = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === 'user-agent') {
      if (!group || inRules) groups.push((group = { agents: [], rules: [] }));
      inRules = false;
      group.agents.push(value.toLowerCase());
    } else if (group && (key === 'allow' || key === 'disallow')) {
      inRules = true;
      if (value) group.rules.push({ allow: key === 'allow', value });
    }
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== '*' && AGENT.includes(a)));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  const hits = rules.filter(({ value }) => {
    const end = value.endsWith('$');
    const pattern = (end ? value.slice(0, -1) : value).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp('^' + pattern + (end ? '$' : '')).test(path);
  });
  // The longest rule wins, and a tie goes to "allow".
  hits.sort((a, b) => b.value.length - a.value.length || b.allow - a.allow);
  return hits.length ? hits[0].allow : true;
}

async function get(url) {
  return fetch(url, { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(30_000) });
}

export async function readPage(url) {
  const { origin, pathname, search } = new URL(url);
  const robots = await get(origin + '/robots.txt');
  // A missing robots.txt means no rules. Any other failure means we can't know, so we stay out.
  if (!robots.ok && robots.status !== 404) throw new Error(`robots.txt answered ${robots.status}`);
  if (robots.ok && !allowed(await robots.text(), pathname + search)) throw new Error('robots.txt does not allow this page');
  const page = await get(url);
  if (!page.ok) throw new Error(`the page answered ${page.status}`);
  return page.text();
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rarr: '→', times: '×', hellip: '…' };

export function toLines(html) {
  return html
    .replace(/<(script|style|noscript|svg|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br|tr|table|section|article|details|summary|header|main|time)\b[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
      if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
      const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 2);
}

// The date a guide says it was last changed, as YYYY-MM-DD, or null.
export function updatedOn(html) {
  const found =
    html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})/) ||
    html.match(/article:modified_time"[^>]*content="(\d{4}-\d{2}-\d{2})/) ||
    html.match(/content="(\d{4}-\d{2}-\d{2})[^"]*"[^>]*article:modified_time"/);
  return found ? found[1] : null;
}
