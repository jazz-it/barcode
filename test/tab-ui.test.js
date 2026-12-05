import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

async function styles() {
  const [react, pages] = await Promise.all([
    read('../src/styles.css'),
    read('../site/styles.css')
  ]);
  assert.equal(react, pages, 'React i GitHub Pages moraju koristiti isti CSS');
  return react;
}

test('mobilno zaglavlje koraka dopušta sužavanje teksta, ali ne i oznake 01/02/03', async () => {
  const css = await styles();
  const mobile = css.slice(css.indexOf('@media (max-width: 700px)'), css.indexOf('@media (max-width: 390px)'));
  const narrow = css.slice(css.indexOf('@media (max-width: 390px)'), css.indexOf('@media (max-width: 480px)'));

  assert.match(mobile, /\.section-heading\s*>\s*div:first-child\s*\{[^}]*flex:\s*1\s+1\s+0[^}]*min-width:\s*0/s);
  assert.match(mobile, /\.section-heading\s+\.section-icon\s*\{[^}]*flex:\s*0\s+0\s+46px/s);
  assert.match(narrow, /\.section-icon\s*\{[^}]*width:\s*36px[^}]*height:\s*36px[^}]*flex-basis:\s*36px/s);
});

test('sva tri taba koriste isti spoj s karticom, a aktivni se razlikuje samo bojom stanja', async () => {
  const css = await styles();
  const baseStart = css.indexOf('.stepper__item {');
  const baseEnd = css.indexOf('.stepper__item:disabled', baseStart);
  const base = css.slice(baseStart, baseEnd);

  assert.ok(baseStart >= 0 && baseEnd > baseStart);
  assert.match(css, /\.stepper\s*\{[^}]*margin-bottom:\s*0/s);
  assert.match(css, /\.form-card,\s*\.result-card\s*\{[^}]*border:\s*1px solid var\(--card-border\)/s);
  assert.match(base, /border-radius:\s*14px 14px 0 0/);
  assert.match(base, /border-bottom-color:\s*var\(--surface\)/);
  assert.match(base, /margin-bottom:\s*-1px/);
  assert.match(css, /\.stepper__item\.is-current\s*\{[^}]*--tab-outline:\s*var\(--card-border\)[^}]*--tab-surface:\s*var\(--surface\)/s);
  assert.doesNotMatch(css, /\.stepper__item\.is-current::before|\.stepper__item\.is-current::after/);
  const mobileFallback = css.slice(css.indexOf('@media (max-width: 700px)'), css.indexOf('@media (max-width: 390px)'));
  const narrowFallback = css.slice(css.indexOf('@media (max-width: 390px)'), css.indexOf('@media (max-width: 480px)'));
  assert.match(mobileFallback, /\.stepper__item\s*\{[^}]*border-radius:\s*10px 10px 0 0/s);
  assert.doesNotMatch(mobileFallback, /\.stepper__item\.is-current\s*\{/);
  assert.match(narrowFallback, /\.stepper__item\s*\{[^}]*border-radius:\s*10px 10px 0 0/s);
});

test('round-out geometrija primjenjuje jednaku putanju na sve tabove', async () => {
  const css = await styles();
  const shapeStart = css.indexOf('@supports (clip-path: shape(');
  const shapeEnd = css.indexOf('@media (prefers-reduced-motion', shapeStart);
  const shape = css.slice(shapeStart, shapeEnd);

  assert.ok(shapeStart >= 0 && shapeEnd > shapeStart);
  assert.match(shape, /\.stepper__item\s*\{[^}]*border-color:\s*transparent[^}]*border-radius:\s*0[^}]*background:\s*transparent/s);
  assert.match(shape, /\.stepper__item::before,\s*\.stepper__item::after\s*\{/);
  assert.match(shape, /clip-path:\s*shape\(/);
  assert.match(shape, /inset:\s*-1px -1px -1px/);
  assert.match(shape, /inset:\s*0 0 -2px/);
  assert.match(shape, /background:\s*var\(--tab-outline\)/);
  assert.match(shape, /background:\s*var\(--tab-surface\)/);
  assert.doesNotMatch(shape, /\.is-current::before|\.is-current::after/);
});

test('aktivni, dovršeni i dostupni tabovi imaju različite boje, ali zajedničku geometriju', async () => {
  const css = await styles();
  assert.match(css, /\.stepper__item\.is-current\s*\{[^}]*--tab-outline:\s*var\(--card-border\)[^}]*--tab-surface:\s*var\(--surface\)/s);
  assert.match(css, /\.stepper__item\.is-complete\s*\{[^}]*--tab-outline:\s*#b8d9cf[^}]*--tab-surface:\s*#f4fbf8/s);
  assert.match(css, /\.stepper__item\.is-available\s*\{[^}]*--tab-outline:\s*#c4d5e5[^}]*--tab-surface:\s*rgba\(255,255,255,\.9\)/s);
  assert.match(css, /:root\[data-theme="dark"\] \.stepper__item\.is-current\s*\{[^}]*--tab-surface:\s*var\(--surface\)/s);
  assert.match(css, /:root\[data-theme="dark"\] \.stepper__item\.is-complete\s*\{[^}]*--tab-surface:\s*#1a342e/s);
});

test('rub forme vidljiv je ispod neaktivnih tabova, a aktivni tab prekriva liniju', async () => {
  const css = await styles();
  assert.match(css, /\.stepper::after\s*\{[^}]*position:\s*absolute[^}]*z-index:\s*1[^}]*bottom:\s*0[^}]*height:\s*1px[^}]*background:\s*var\(--card-border\)[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.stepper__item\s*\{[^}]*z-index:\s*0/s);
  assert.match(css, /\.stepper__item\.is-current\s*\{[^}]*z-index:\s*3/s);
});

test('forma ima ravne gornje kutove i ne ovisi o aktivnom koraku', async () => {
  const css = await styles();
  const react = await read('../src/App.jsx');
  const pagesHtml = await read('../site/index.html');
  const pagesApp = await read('../site/app.js');

  assert.match(css, /\.form-card\s*\{\s*border-radius:\s*0 0 20px 20px\s*;\s*\}/);
  const narrow = css.slice(css.indexOf('@media (max-width: 390px)'), css.indexOf('@media (max-width: 480px)'));
  assert.match(narrow, /\.form-card\s*\{\s*border-radius:\s*0 0 15px 15px\s*;\s*\}/);
  assert.doesNotMatch(css, /\.form-card\.form-card--step-[012]/);
  assert.match(react, /<form className="form-card" onSubmit=\{handleGenerate\} noValidate>/);
  assert.match(pagesHtml, /<form class="form-card" id="payment-form" novalidate>/);
  assert.doesNotMatch(pagesApp, /formElement\.classList\.(?:remove|add)\([^)]*form-card--step/);
});

test('mobilni stepper zadržava jednak vodoravni raspored svih triju tabova', async () => {
  const css = await styles();
  const compact = css.slice(css.indexOf('@media (max-width: 480px)'), css.indexOf('@media (max-width: 350px)'));
  const narrow = css.slice(css.indexOf('@media (max-width: 350px)'), css.indexOf('/*\n * The active first/third tab'));

  assert.match(compact, /\.stepper\s*\{[^}]*display:\s*flex[^}]*flex-flow:\s*row nowrap[^}]*width:\s*100%[^}]*min-width:\s*0/s);
  assert.match(compact, /\.stepper__item\s*\{[^}]*flex:\s*1 1 0[^}]*width:\s*0[^}]*min-width:\s*0[^}]*flex-direction:\s*row[^}]*min-height:\s*52px/s);
  assert.match(compact, /\.stepper__number\s*\{[^}]*flex:\s*0 0 24px/s);
  assert.match(compact, /\.stepper__text\s*\{[^}]*flex:\s*0 1 auto[^}]*min-width:\s*0/s);
  assert.match(compact, /\.stepper__text strong\s*\{[^}]*white-space:\s*nowrap/s);
  assert.doesNotMatch(compact, /flex-direction:\s*column/);
  assert.match(narrow, /\.stepper__item\s*\{[^}]*min-height:\s*48px[^}]*padding:\s*6px 2px 7px/s);
  assert.match(narrow, /\.stepper__number\s*\{[^}]*flex-basis:\s*21px/s);
});

test('round-out geometrija zadržava punu širinu i simetrično spaja oba donja kuta', async () => {
  const css = await styles();
  const shapeStart = css.indexOf('@supports (clip-path: shape(');
  const shapeEnd = css.indexOf('@media (prefers-reduced-motion', shapeStart);
  const shape = css.slice(shapeStart, shapeEnd);

  assert.match(shape, /from var\(--tab-top-girth\) 100%/);
  assert.match(shape, /curve to 0 calc\(100% - var\(--tab-bottom-girth\)\) with 0 100%/);
  assert.match(shape, /vline to var\(--tab-top-girth\)/);
  assert.match(shape, /curve to var\(--tab-top-girth\) 0 with 0 0/);
  assert.match(shape, /curve to 100% var\(--tab-top-girth\) with 100% 0/);
  assert.match(shape, /vline to calc\(100% - var\(--tab-bottom-girth\)\)/);
  assert.match(shape, /curve to calc\(100% - var\(--tab-top-girth\)\) 100% with 100% 100%/);
  assert.match(shape, /--tab-top-girth:\s*10px/);
  assert.match(shape, /--tab-top-girth:\s*9px/);
  assert.doesNotMatch(shape, /curve to var\(--tab-bottom-girth\) calc\(100% - var\(--tab-bottom-girth\)\)/);
  const mobile = css.slice(css.indexOf('@media (max-width: 480px)'), shapeEnd);
  assert.match(mobile, /--tab-bottom-girth:\s*clamp\(3px, 1vw, 4px\)/);
  assert.match(mobile, /--tab-bottom-girth:\s*clamp\(2px, 0\.75vw, 3px\)/);
});
