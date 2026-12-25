import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readTemplate, splitDesign } from '../scripts/template.mjs';

test('splits values into text and holes', () => {
  const [node] = readTemplate('<div style="color: {{c}}" hint-placeholder-val="{{ x }}">Hi {{ a.b }}</div>');
  assert.deepEqual(node.attrs, { style: ['color: ', { get: 'c' }] });
  assert.deepEqual(node.kids, [{ text: ['Hi ', { get: 'a.b' }] }]);
});

test('refuses a tag that is not closed', () => {
  assert.throws(() => splitDesign('<x-dc></x-dc>'), /helmet/);
});

test('reads the whole design', async () => {
  const design = splitDesign(await readFile(new URL('../app/Main.dc.html', import.meta.url), 'utf8'));
  assert.ok(readTemplate(design.template).length > 0);
  assert.match(design.script, /class Component extends DCLogic/);
});
