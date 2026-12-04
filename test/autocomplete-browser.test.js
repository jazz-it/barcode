import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const reactSource = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const staticHtml = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

test('React prilagođena autocomplete polja isključuju izvorni browser autocomplete', () => {
  assert.match(reactSource, /autoComplete="off"/);
  assert.match(reactSource, /autoCorrect="off"/);
  assert.match(reactSource, /autoCapitalize="off"/);
  assert.match(reactSource, /spellCheck=\{false\}/);
  assert.doesNotMatch(reactSource, /autoComplete=\{`section-\$\{prefix\} (?:postal-code|address-level2)`\}/);
});

test('statička stranica koristi samo prilagođeni autocomplete za poštanski broj i mjesto', () => {
  const customInputs = [...staticHtml.matchAll(/<input\b[^>]*data-autocomplete="(?:postal-code|city)"[^>]*>/g)]
    .map(([tag]) => tag);
  assert.equal(customInputs.length, 4, 'očekuju se polja platitelja i primatelja');
  for (const tag of customInputs) {
    assert.match(tag, /autocomplete="off"/);
    assert.match(tag, /autocorrect="off"/);
    assert.match(tag, /autocapitalize="off"/);
    assert.match(tag, /spellcheck="false"/);
    assert.doesNotMatch(tag, /autocomplete="section-/);
  }
});
