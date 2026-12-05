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
  const narrow = css.slice(css.indexOf('@media (max-width: 390px)'), css.indexOf('@media (prefers-reduced-motion'));

  assert.match(mobile, /\.section-heading\s*>\s*div:first-child\s*\{[^}]*flex:\s*1\s+1\s+0[^}]*min-width:\s*0/s);
  assert.match(mobile, /\.section-heading\s+\.section-icon\s*\{[^}]*flex:\s*0\s+0\s+46px/s);
  assert.match(narrow, /\.section-icon\s*\{[^}]*width:\s*36px[^}]*height:\s*36px[^}]*flex-basis:\s*36px/s);
});

test('aktivni stepper tab dijeli površinsku boju i rub s karticom obrasca', async () => {
  const css = await styles();

  assert.match(css, /--card-border:\s*var\(--line\)/);
  assert.match(css, /\.stepper\s*\{[^}]*margin-bottom:\s*0/s);
  assert.match(css, /\.form-card,\s*\.result-card\s*\{[^}]*border:\s*1px solid var\(--card-border\)/s);
  assert.match(css, /\.stepper__item\.is-current\s*\{[^}]*border-color:\s*var\(--card-border\)[^}]*border-bottom-color:\s*var\(--surface\)[^}]*border-radius:\s*14px 14px 0 0[^}]*background:\s*var\(--surface\)/s);
  assert.match(css, /:root\[data-theme="dark"\]\s+\.stepper__item\.is-current\s*\{[^}]*background:\s*var\(--surface\)/s);
});

test('aktivni tab koristi CSS shape() round-out efekt s kompatibilnim fallbackom', async () => {
  const css = await styles();
  const fallbackStart = css.indexOf('/* Fallback tab:');
  const fallbackEnd = css.indexOf('.stepper__item.is-complete', fallbackStart);
  const fallback = css.slice(fallbackStart, fallbackEnd);
  const shapeStart = css.indexOf('@supports (clip-path: shape(');
  const shapeEnd = css.indexOf('@media (prefers-reduced-motion', shapeStart);
  const shape = css.slice(shapeStart, shapeEnd);

  assert.ok(fallbackStart >= 0 && fallbackEnd > fallbackStart);
  assert.match(fallback, /border-radius:\s*14px 14px 0 0/);
  assert.ok(shapeStart >= 0 && shapeEnd > shapeStart);
  assert.match(shape, /\.stepper__item\.is-current::before/);
  assert.match(shape, /\.stepper__item\.is-current::after/);
  assert.match(shape, /clip-path:\s*shape\(/);
  assert.match(shape, /inset:\s*-1px -1px -1px/);
  assert.match(shape, /inset:\s*0 0 -2px/);
  assert.match(shape, /background:\s*var\(--card-border\)/);
  assert.match(shape, /background:\s*var\(--surface\)/);
});

test('neaktivni tabovi zadržavaju postojeće boje i obrube', async () => {
  const css = await styles();
  assert.match(css, /\.stepper__item\s*\{[^}]*border:\s*1px solid var\(--line\)[^}]*background:\s*rgba\(255,255,255,0\.72\)/s);
  assert.match(css, /\.stepper__item\.is-complete\s*\{[^}]*background:\s*#f4fbf8/);
  assert.match(css, /\.stepper__item\.is-available\s*\{[^}]*background:\s*rgba\(255,255,255,\.9\)/);
});

test('kartica spaja gornji lijevi ili desni kut s odgovarajućim aktivnim tabom', async () => {
  const css = await styles();
  const react = await read('../src/App.jsx');
  const pagesHtml = await read('../site/index.html');
  const pagesApp = await read('../site/app.js');

  assert.match(css, /\.form-card\.form-card--step-0\s*\{\s*border-top-left-radius:\s*0\s*;/);
  assert.match(css, /\.form-card\.form-card--step-2\s*\{\s*border-top-right-radius:\s*0\s*;/);
  assert.match(react, /className=\{`form-card form-card--step-\$\{step\}`\}/);
  assert.match(pagesHtml, /<form class="form-card form-card--step-0" id="payment-form"/);
  assert.match(pagesApp, /formElement\.classList\.remove\('form-card--step-0', 'form-card--step-1', 'form-card--step-2'\)/);
  assert.match(pagesApp, /formElement\.classList\.add\(`form-card--step-\$\{currentStep\}`\)/);
});

test('mobilni stepper zadržava broj i naziv u jednom retku te svim tabovima daje jednaku širinu', async () => {
  const css = await styles();
  const compact = css.slice(css.indexOf('@media (max-width: 480px)'), css.indexOf('/*\n * The active first/third tab'));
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

test('round-out geometrija čuva punu širinu aktivnog taba i simetrično uvlači samo donje kutove', async () => {
  const css = await styles();
  const shapeStart = css.indexOf('@supports (clip-path: shape(');
  const shapeEnd = css.indexOf('@media (prefers-reduced-motion', shapeStart);
  const shape = css.slice(shapeStart, shapeEnd);

  // Obje bočne stranice moraju ležati na vanjskim rubovima širine elementa.
  assert.match(shape, /from var\(--tab-top-girth\) 100%/);
  assert.match(shape, /curve to 0 calc\(100% - var\(--tab-bottom-girth\)\) with 0 100%/);
  assert.match(shape, /vline to var\(--tab-top-girth\)/);
  assert.match(shape, /curve to var\(--tab-top-girth\) 0 with 0 0/);
  assert.match(shape, /curve to 100% var\(--tab-top-girth\) with 100% 0/);
  assert.match(shape, /vline to calc\(100% - var\(--tab-bottom-girth\)\)/);
  assert.match(shape, /curve to calc\(100% - var\(--tab-top-girth\)\) 100% with 100% 100%/);

  // Horizontalni radijus donjih lukova ostaje tab-top-girth; donja vrijednost
  // mijenja samo koordinatu Y, pa mobilno smanjenje ne sužava tab.
  assert.match(shape, /--tab-top-girth:\s*10px/);
  assert.match(shape, /--tab-top-girth:\s*9px/);
  assert.match(shape, /curve to 0 calc\(100% - var\(--tab-bottom-girth\)\) with 0 100%/);
  assert.doesNotMatch(shape, /curve to var\(--tab-bottom-girth\) calc\(100% - var\(--tab-bottom-girth\)\)/);
  const mobile = css.slice(css.indexOf('@media (max-width: 480px)'), shapeEnd);
  assert.match(mobile, /--tab-bottom-girth:\s*clamp\(3px, 1vw, 4px\)/);
  assert.match(mobile, /--tab-bottom-girth:\s*clamp\(2px, 0\.75vw, 3px\)/);
});
