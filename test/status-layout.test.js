import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('tekst prepoznavanja banke nastavlja se nakon statusne točke i prelama unutar svojeg bloka', async () => {
  const [css, react, html] = await Promise.all([
    read('../src/styles.css'), read('../src/App.jsx'), read('../site/index.html')
  ]);
  assert.match(css, /\.bank-match\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*nowrap[^}]*align-items:\s*flex-start/s);
  assert.match(css, /\.bank-status-text\s*\{[^}]*flex:\s*1 1 auto[^}]*min-width:\s*0/s);
  assert.match(react, /<span className="bank-status-text">/);
  assert.match(html, /<span id="bank-status-text" class="bank-status-text"><\/span>/);
});
