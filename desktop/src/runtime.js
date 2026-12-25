// Draws the design's template with Preact. The template is a tree that scripts/template.mjs made from the HTML.
import { h, render } from 'preact';

const look = (path, scope) => path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), scope);

// A value is plain text, or a list of texts and { get } holes. A single hole keeps its type.
const fill = (value, scope) => {
  if (typeof value === 'string') return value;
  if (value.length === 1) return look(value[0].get, scope);
  return value.map(part => (typeof part === 'string' ? part : look(part.get, scope) ?? '')).join('');
};

const TYPED = new Set(['checkbox', 'radio', 'file']);

function draw(node, scope) {
  if (node.text) {
    const value = fill(node.text, scope);
    return value === true || value === false ? null : value;
  }
  if (node.tag === 'sc-if') return fill(node.attrs.value, scope) ? node.kids.map(kid => draw(kid, scope)) : null;
  if (node.tag === 'sc-for') {
    const list = fill(node.attrs.list, scope) || [];
    return list.map(item => {
      const inner = Object.create(scope);
      inner[node.attrs.as] = item;
      return node.kids.map(kid => draw(kid, inner));
    });
  }
  const props = {};
  for (const [name, raw] of Object.entries(node.attrs)) {
    const value = fill(raw, scope);
    // Typing should update the app at once, as it does in the prototype.
    if (name === 'onChange' && (node.tag === 'textarea' || (node.tag === 'input' && !TYPED.has(node.attrs.type)))) props.onInput = value;
    else props[name] = value;
  }
  return h(node.tag, props, ...node.kids.map(kid => draw(kid, scope)));
}

export class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(next) {
    this.state = { ...this.state, ...next };
    if (this.redraw) this.redraw();
  }
}

export function mount(Component, template, place) {
  const app = new Component({});
  let due = false;
  const paint = () => {
    due = false;
    // Object.create keeps loop variables apart from the values of the whole app.
    render(template.map(node => draw(node, app.renderVals())), place);
    if (app.componentDidUpdate) app.componentDidUpdate();
  };
  app.redraw = () => { if (!due) { due = true; queueMicrotask(paint); } };
  paint();
  if (app.componentDidMount) app.componentDidMount();
  return app;
}
