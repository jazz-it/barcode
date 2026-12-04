import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('React i statička verzija koriste identična mobilna CSS pravila', async () => {
  assert.equal(await read('../src/styles.css'), await read('../site/styles.css'));
});

test('pozadina HTML-a i tijela ostaje ispravna u svijetloj i tamnoj temi', async () => {
  const css = await read('../site/styles.css');
  assert.match(css, /html\s*\{[^}]*background-color:\s*var\(--page-bg\)/s);
  assert.match(css, /body\s*\{[^}]*background-color:\s*var\(--page-bg\)/s);
  assert.match(css, /:root\[data-theme="dark"\]\s*\{[^}]*background-color:\s*var\(--page-bg\)/s);
  assert.match(css, /:root\[data-theme="dark"\]\s+body\s*\{[^}]*background-color:\s*var\(--page-bg\)/s);
});

test('mobilni layout ne nameće širu stranicu od viewporta', async () => {
  const css = await read('../site/styles.css');
  assert.match(css, /body\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100%[^}]*min-width:\s*0/s);
  assert.match(css, /html,\s*body\s*\{[^}]*overflow-x:\s*clip/s);
  assert.match(css, /\.app-shell\s*\{[^}]*width:\s*100%[^}]*max-width:\s*560px/s);
  assert.match(css, /\.form-card,\s*\.result-card\s*\{[^}]*max-width:\s*100%/s);
});

test('zaglavlje je na mobitelu kompaktno, bez dekorativnog logotipa i višerednog opisa', async () => {
  const css = await read('../site/styles.css');
  const mobile = css.slice(css.indexOf('@media (max-width: 700px)'), css.indexOf('@media (max-width: 390px)'));
  assert.match(mobile, /\.brand-mark\s*\{\s*display:\s*none;/);
  assert.match(mobile, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+44px/);
  assert.match(mobile, /-webkit-line-clamp:\s*1/);
  assert.match(mobile, /margin:\s*0\s+0\s+14px/);
});

test('polja na mobitelu ostaju najmanje 16 px i ne potiču automatski zoom pri fokusu', async () => {
  const css = await read('../site/styles.css');
  assert.match(css, /\.field input\s*\{[^}]*font-size:\s*max\(16px,\s*1rem\)/s);
  const mobile = css.slice(css.indexOf('@media (max-width: 700px)'), css.indexOf('@media (max-width: 390px)'));
  assert.match(mobile, /\.field input\s*\{[^}]*font-size:\s*16px/s);
  assert.match(css, /text-size-adjust:\s*100%/);
});

test('viewport ostavlja pinch-to-zoom dostupnim i prilagođava layout mobilnoj tipkovnici', async () => {
  for (const path of ['../index.html', '../site/index.html']) {
    const html = await read(path);
    assert.match(html, /name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"/);
    assert.doesNotMatch(html, /maximum-scale\s*=\s*1|user-scalable\s*=\s*no/i);
  }
});


test('mobilni round-out smanjuje samo donje lukove i čuva desktopno zaobljenje gornjih kutova', async () => {
  const css = await read('../src/styles.css');
  const shapeStart = css.indexOf('@supports (clip-path: shape(');
  const shapeEnd = css.indexOf('@media (prefers-reduced-motion', shapeStart);
  const shape = css.slice(shapeStart, shapeEnd);

  assert.match(shape, /--tab-top-girth:\s*10px/);
  assert.match(shape, /--tab-bottom-girth:\s*10px/);
  assert.match(shape, /--tab-top-girth:\s*9px/);
  assert.match(shape, /--tab-bottom-girth:\s*9px/);
  assert.match(shape, /vline to var\(--tab-top-girth\)/);
  assert.match(shape, /curve to calc\(var\(--tab-top-girth\) \* 2\) 0/);
  assert.match(shape, /vline to calc\(100% - var\(--tab-bottom-girth\)\)/);

  const mobileOverride = css.slice(css.lastIndexOf('/*\n * Na mobitelu smanjuju se samo donji lukovi'));
  assert.match(mobileOverride, /@media\s*\(max-width:\s*480px\)[\s\S]*@supports\s*\(clip-path:\s*shape\(/);
  assert.match(mobileOverride, /::before\s*\{\s*--tab-bottom-girth:\s*clamp\(3px,\s*1vw,\s*4px\)/);
  assert.match(mobileOverride, /::after\s*\{\s*--tab-bottom-girth:\s*clamp\(2px,\s*0\.75vw,\s*3px\)/);
  assert.doesNotMatch(mobileOverride, /--tab-top-girth\s*:/, 'mobilna pravila ne smiju smanjiti gornje lukove');
});
