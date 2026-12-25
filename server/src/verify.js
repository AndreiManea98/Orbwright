// Ordinary code that checks the AI's answer against the page. A change that fails is left out.
const flat = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim();
const digits = (s) => flat(s).match(/\d+(?:\.\d+)?/g) ?? [];

export function problem(change, source, today) {
  const page = flat(source);
  const quote = flat(change.quote);
  if (quote.length < 12 || !page.includes(quote)) return 'the quote is not on the page';
  if (!change.names.length || !change.names.every((n) => n.trim() && page.includes(flat(n)))) return 'a name is not on the page';
  const known = new Set(digits(change.quote));
  const made = digits([change.title, change.text, change.numbers].join(' ')).find((n) => !known.has(n));
  if (made) return `the number ${made} is not in the quote`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(change.date) || Number.isNaN(Date.parse(change.date)) || change.date > today) return 'the date is not valid';
  if (!page.includes(flat(change.patch.split(/\s+hotfix/i)[0]))) return 'the patch is not on the page';
  if (change.title.length > 90 || change.text.length > 400 || change.numbers.length > 500) return 'it is too long';
  return null;
}

export const keyOf = (c) => flat([c.patch, c.kind, [...c.names].sort().join('|')].join(' / '));
