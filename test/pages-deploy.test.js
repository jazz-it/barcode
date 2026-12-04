import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUB3A_CURRENCIES as STATIC_CURRENCIES, validateStepThree as validateStaticStepThree } from '../site/lib/validation.js';
import { PURPOSE_CODES as publishedPurposeCodes } from '../site/data/purpose-codes.js';
import { buildPostalCityOptions as buildStaticPostalCityOptions, buildPostalOfficeOptions as buildStaticPostalOfficeOptions, filterPostalOfficeOptions as filterStaticPostalOfficeOptions } from '../site/autocomplete.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const packageJson = JSON.parse(await read('../package.json'));
const stripCacheVersion = (source) => source.replace(/\?v=\d+\.\d+\.\d+/g, '');

test('statička objava koristi iste validacijske module kao React izvor', async () => {
  assert.equal(stripCacheVersion(await read('../site/lib/validation.js')), await read('../src/lib/validation.js'));
  assert.equal(stripCacheVersion(await read('../site/lib/payment-models.js')), await read('../src/lib/payment-models.js'));
  assert.equal(stripCacheVersion(await read('../site/data/currencies.js')), await read('../src/data/currencies.js'));
  assert.equal(stripCacheVersion(await read('../site/data/purpose-codes.js')), await read('../src/data/purpose-codes.js'));
  assert.equal(stripCacheVersion(await read('../site/lib/autocomplete.js')), await read('../src/lib/autocomplete.js'));
});


test('statički autocomplete izvozi i koristi zasebne popise poštanskih ureda i naselja', async () => {
  const sample = [
    { postalCode: '20207', city: 'Mlini', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Plat', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Srebreno', postalOffice: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' }
  ];
  const officialOffices = [
    { postalCode: '20207', postalOffice: 'Mlini', city: 'Mlini' },
    { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' }
  ];
  const offices = buildStaticPostalOfficeOptions(sample, officialOffices);
  const cities = buildStaticPostalCityOptions(sample, officialOffices);
  assert.deepEqual(offices.map((item) => `${item.postalCode} — ${item.postalOffice}`), [
    '10000 — Zagreb',
    '20207 — Mlini'
  ]);
  assert.equal(filterStaticPostalOfficeOptions(offices, '2027')[0].postalCode, '20207');
  assert.ok(cities.some((item) => item.city === 'Mlini' && item.postalCode === '20207'));
  const app = await read('../site/app.js');
  assert.match(app, /buildPostalOfficeOptions\(postalPlaces, postalOffices\)/);
  assert.match(app, /buildPostalCityOptions\(postalPlaces, postalOffices\)/);
  assert.match(app, /filterPostalOfficeOptions\(postalOfficeOptions, query, digits.length > 0 && digits.length <= 2 \? 50 : 12\)/);
  assert.match(app, /postalValidationPlaces = \[...postalPlaces, ...postalOffices\]/);
  const dataModule = await read('../site/data.js');
  assert.match(dataModule, /export const postalOffices =/);
});

test('GitHub Pages objava koristi relativne putanje i lokalne resurse', async () => {
  const html = await read('../site/index.html');
  const version = packageJson.version.replaceAll('.', '\\.');
  assert.match(html, new RegExp(`href=\"\\.\\/styles\\.css\\?v=${version}\"`));
  assert.match(html, new RegExp(`src=\"\\.\\/app\\.js\\?v=${version}\"`));
  assert.equal((html.match(new RegExp(`<script type=\"module\" src=\"\\.\\/app\\.js\\?v=${version}\"`, 'g')) ?? []).length, 1, 'statička aplikacija mora imati samo jednu ulaznu skriptu');
  assert.match(html, new RegExp(`src=\"\\.\\/js\\/pdf417\\.js\\?v=${version}\"`));
  assert.doesNotMatch(html, /(?:src|href)="\/(?!\/)/);
  for (const asset of ['../site/index.html', '../site/app.js', '../site/styles.css', '../site/data.js', '../site/js/pdf417.js', '../site/js/bcmath.js', '../site/js/libbcmath.js', '../site/lib/autocomplete.js', '../site/favicon.svg', '../site/.nojekyll']) {
    await access(new URL(asset, import.meta.url), constants.R_OK);
  }
});

test('svi statički resursi i ES moduli imaju cache-busting verziju iz package.json', async () => {
  const expectedVersion = packageJson.version;

  for (const htmlPath of ['../index.html', '../site/index.html']) {
    const html = await read(htmlPath);
    const references = [...html.matchAll(/\b(?:src|href)=["'](\.\/[^"']+)["']/g)].map((match) => match[1]);
    const cacheable = references.filter((reference) => /\.(?:css|js|svg)(?:\?|$)/i.test(reference));
    assert.ok(cacheable.length > 0, `${htmlPath} mora sadržavati lokalne resurse`);
    for (const reference of cacheable) {
      const url = new URL(reference, 'https://example.test/project/');
      assert.equal(url.searchParams.get('v'), expectedVersion, `${htmlPath}: ${reference} mora imati cache verziju ${expectedVersion}`);
    }
  }

  async function collectJsFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const absolute = resolve(directory, entry.name);
      if (entry.isDirectory()) files.push(...await collectJsFiles(absolute));
      else if (entry.isFile() && entry.name.endsWith('.js')) files.push(absolute);
    }
    return files;
  }

  const moduleFiles = await collectJsFiles(resolve(ROOT, 'site'));
  for (const moduleFile of moduleFiles) {
    const source = await readFile(moduleFile, 'utf8');
    const imports = [...source.matchAll(/(?:from\s+|import\s*\(\s*)["'](\.\.?\/[^"']+\.js(?:\?[^"']*)?)["']/g)].map((match) => match[1]);
    for (const importPath of imports) {
      const url = new URL(importPath, 'https://example.test/module/');
      assert.equal(url.searchParams.get('v'), expectedVersion, `${moduleFile}: ${importPath} mora imati cache verziju ${expectedVersion}`);
      const diskPath = resolve(dirname(moduleFile), importPath.split('?')[0]);
      await access(diskPath, constants.R_OK);
    }
  }
});

test('statička objava koristi EUR kao nepromjenjivu valutu i istu validaciju', async () => {
  assert.deepEqual(STATIC_CURRENCIES, ['EUR']);
  assert.deepEqual(publishedPurposeCodes, (await import('../src/data/purpose-codes.js')).PURPOSE_CODES);
  assert.match(validateStaticStepThree({ currency: 'USD', amount: '', model: 'HR99', reference: '', description: '' }).currency, /samo valuta EUR/);
  const html = await read('../site/index.html');
  assert.match(html, /id="currency"[^>]+value="EUR"[^>]+readonly/i);
  assert.doesNotMatch(html, /currency-list|<datalist[^>]*currency/i);
  assert.match(html, /id="currency"[^>]+readonly[^>]+aria-describedby="currency-hint"/i);
  assert.match(await read('../site/styles.css'), /\.result-actions \.button \{ min-height: 46px; \}/);
  const styles = await read('../site/styles.css');
  assert.match(styles, /\.form-card, \.result-card \{[^}]*overflow:\s*visible;/s, 'kartica ne smije odrezati padajući izbornik');
  assert.match(styles, /\.field-grid--postal \{[^}]*overflow:\s*visible/s, 'par poštanskih polja mora dopustiti prelijevanje listboxa');
  assert.match(styles, /\.autocomplete__option \{[^}]*white-space:\s*normal/s, 'duži prijedlozi moraju se prelamati umjesto odrezati');
});

test('statički obrazac ne izlaže poznate probleme i povezuje polja s porukama', async () => {
  const html = await read('../site/index.html');
  const app = await read('../site/app.js');
  assert.match(html, /id="model-error" data-error-for="model"/);
  assert.match(html, /id="purposeCode-error" data-error-for="purposeCode"/);
  assert.match(html, /id="reference-error" data-error-for="reference"/);
  assert.match(app, /currency: 'EUR'/);
  assert.doesNotMatch(app, /isCopied/);
  assert.match(app, /referenceInput.disabled = isHr99/);
  assert.match(app, /buildHub3ARecord/);
  assert.match(app, /validateAll/);
  assert.match(html, /id="payer-postal-hint"/);
  assert.match(html, /class="step-panel" data-step-panel="0"/, 'prvi korak mora biti vidljiv pri učitavanju');
  assert.match(html, /class="step-panel is-hidden" data-step-panel="1"/);
  assert.match(html, /class="step-panel is-hidden" data-step-panel="2"/);
  const payerStep = html.match(/<section class="step-panel" data-step-panel="0"[\s\S]*?<\/section>/)?.[0] ?? '';
  const recipientStep = html.match(/<section class="step-panel is-hidden" data-step-panel="1"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(payerStep, 'HTML mora sadržavati prvi korak');
  assert.doesNotMatch(payerStep, /\brequired\b/i, 'nijedno polje platitelja ne smije imati HTML required');
  assert.match(recipientStep, /\brequired\b/i, 'obvezna polja primatelja moraju ostati required');
  const reactApp = await read('../src/App.jsx');
  const reactPayerStep = reactApp.match(/step === 0 && \([\s\S]*?\n\s*\)}/)?.[0] ?? '';
  const reactRecipientStep = reactApp.match(/step === 1 && \([\s\S]*?\n\s*\)}/)?.[0] ?? '';
  const reactPaymentStep = reactApp.match(/step === 2 && \([\s\S]*?\n\s*\)}/)?.[0] ?? '';
  assert.ok(reactPayerStep, 'React aplikacija mora sadržavati prvi korak');
  assert.ok(reactRecipientStep, 'React aplikacija mora sadržavati drugi korak');
  assert.ok(reactPaymentStep, 'React aplikacija mora sadržavati treći korak');
  assert.doesNotMatch(reactPayerStep, /\brequired\s*(?:=|\})/, 'React polja platitelja ne smiju biti obvezna');
  assert.match(reactRecipientStep, /\brequired\b/, 'React polja primatelja moraju semantički biti obvezna');
  assert.match(reactPaymentStep, /\brequired\b/, 'obvezna React polja plaćanja moraju semantički biti obvezna');
  assert.match(app, /panels\.forEach\(\(panel, index\) => panel\.classList\.toggle\('is-hidden', index !== currentStep\)\)/, 'prikazan smije biti samo aktivni korak');
  assert.match(html, /id="global-error"[^>]*class="global-error is-hidden"|class="global-error is-hidden"[^>]*id="global-error"/);
  assert.match(html, /class="raw-data is-hidden"/);
  assert.match(await read('../site/styles.css'), /\.is-hidden\s*\{\s*display:\s*none\s*!important/);
  assert.match(await read('../site/styles.css'), /\.global-error:empty, \.raw-data:empty/);
  assert.doesNotMatch(html, /<datalist\b/);
  assert.match(html, /role="listbox"/);
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /Svi podaci obrasca i generirani PDF417 zapis obrađuju se isključivo u vašem pregledniku/);
  assert.doesNotMatch(html, /početni skup odredišta|pokrenite postupak ažuriranja iz dokumentacije/i);
  assert.match(await read('../site/styles.css'), /\.barcode-canvas\s*\{[^}]*max-width:\s*900px/s);
  assert.match(app, /renderer\.draw\(byteString, canvas, 3, 4, 4, 9\)/);
  assert.match(html, /id="recipient-postal-hint"/);
  assert.match(html, /role="status" aria-live="polite"/);
});

test('sve relativne ES module putanje statičke objave postoje', async () => {
  for (const relativeFile of ['site/app.js', 'site/autocomplete.js']) {
    const absoluteFile = resolve(ROOT, relativeFile);
    const source = await readFile(absoluteFile, 'utf8');
    const importPaths = [...source.matchAll(/(?:from\s+|import\s*\(\s*)['\"](\.\.?\/[^'\"]+)['\"]/g)].map((match) => match[1]);
    assert.ok(importPaths.length > 0, `${relativeFile} treba imati očekivane lokalne module`);
    for (const importPath of importPaths) {
      await access(resolve(dirname(absoluteFile), importPath.split('?')[0]), constants.R_OK);
    }
  }
});

test('instalacijska skripta prolazi Bash provjeru sintakse', () => {
  execFileSync('bash', ['-n', new URL('../install.sh', import.meta.url).pathname]);
});

test('React i GitHub Pages prikazuju do 50 prijedloga za kratki poštanski upit', async () => {
  const react = await readFile(resolve(ROOT, 'src/App.jsx'), 'utf8');
  const pages = await readFile(resolve(ROOT, 'site/app.js'), 'utf8');
  assert.match(react, /limit=\{50\}[\s\S]{0,240}filterPostalOfficeOptions/);
  assert.match(pages, /filterPostalOfficeOptions\(postalOfficeOptions, query, digits.length > 0 && digits.length <= 2 \? 50 : 12\)/);
});
