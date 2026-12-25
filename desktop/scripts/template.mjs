// Reads the design's HTML into the tree that src/runtime.js draws.
import { Parser } from 'htmlparser2';

const parts = text => {
  if (!text.includes('{{')) return text;
  return text.split(/(\{\{[^}]*\}\})/).filter(Boolean)
    .map(part => (part.startsWith('{{') ? { get: part.slice(2, -2).trim() } : part));
};

export function readTemplate(html) {
  const root = { kids: [] };
  const open = [root];
  const parser = new Parser({
    onopentag(tag, attrs) {
      const node = { tag, attrs: {}, kids: [] };
      for (const [name, value] of Object.entries(attrs)) {
        if (!name.startsWith('hint-')) node.attrs[name] = name === 'as' ? value : parts(value);
      }
      open.at(-1).kids.push(node);
      open.push(node);
    },
    ontext(text) {
      if (!text.trim() && text.includes('\n')) return;
      open.at(-1).kids.push({ text: parts(text) });
    },
    onclosetag() { open.pop(); },
  }, { lowerCaseTags: false, lowerCaseAttributeNames: false, decodeEntities: true, recognizeSelfClosing: true });
  parser.end(html);
  if (open.length !== 1) throw new Error('A tag in the template is not closed.');
  return root.kids;
}

// Splits Main.dc.html into its styles, its template and its script.
export function splitDesign(source) {
  const grab = (from, to) => {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start);
    if (start < 0 || end < 0) throw new Error(`The design has no ${from}`);
    return [source.slice(start + from.length, end), end + to.length];
  };
  const [helmet, afterHelmet] = grab('<helmet>', '</helmet>');
  const close = source.lastIndexOf('</x-dc>');
  const script = source.match(/<script[^>]*data-dc-script[^>]*>([\s\S]*?)<\/script>/);
  if (close < 0 || !script) throw new Error('The design has no template or script.');
  return { style: helmet.match(/<style>([\s\S]*?)<\/style>/)[1], template: source.slice(afterHelmet, close), script: script[1] };
}
