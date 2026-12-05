import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const requiredFields = [
  'recipientName',
  'recipientAddress',
  'recipientPostalCode',
  'recipientCity',
  'iban',
  'amount',
  'model',
  'reference',
  'description'
];

const optionalFields = [
  'payerName',
  'payerAddress',
  'payerPostalCode',
  'payerCity',
  'purposeCode',
  'currency'
];

test('oznaka koraka poravnata je na vrh neovisno o visini zaglavlja', async () => {
  const css = await read('../src/styles.css');
  const app = await read('../src/App.jsx');
  const pages = await read('../site/index.html');

  assert.match(css, /\.section-heading\s*\{\s*align-items:\s*flex-start\s*;/);
  assert.doesNotMatch(app, /step-intro/);
  assert.doesNotMatch(pages, /step-intro/);
  assert.equal((app.match(/className="field-legend"/g) ?? []).length, 3);
  assert.equal((pages.match(/class="field-legend"/g) ?? []).length, 3);
});

test('React oznake obveznih polja ovise o izvornom atributu required', async () => {
  const app = await read('../src/App.jsx');
  assert.match(app, /function FieldLabel\([\s\S]*?required && <span className="field__required" aria-hidden="true"> \*<\/span>/);
  assert.equal((app.match(/<FieldLabel htmlFor=\{id\} label=\{label\} required=\{inputProps\.required\} \/>/g) ?? []).length, 2);
  assert.match(app, /const required = prefix === 'recipient'/);
  for (const id of requiredFields) {
    if (['recipientPostalCode', 'recipientCity'].includes(id)) continue;
    const component = id === 'model' ? 'AutocompleteField' : 'Field';
    assert.match(app, new RegExp(`<${component}\\s+id=\"${id}\"[\\s\\S]{0,500}?required`), `${id} mora ostati required u React obrascu`);
  }
});

test('statička inačica označava sva obvezna, ali nijedno neobvezno polje', async () => {
  const html = await read('../site/index.html');
  for (const id of requiredFields) {
    const label = new RegExp(`<label[^>]*for=\"${id}\">[^<]*(?:<span class=\"field__required\" aria-hidden=\"true\"> \\*<\\/span>)<\\/label>`);
    const input = new RegExp(`<input[^>]*id="${id}"[^>]*required`);
    assert.match(html, label, `${id} mora imati crvenu zvjezdicu`);
    assert.match(html, input, `${id} mora zadržati HTML required`);
  }
  const pagesApp = await read('../site/app.js');
  assert.match(pagesApp, /referenceInput\.required = !isHr99[\s\S]*referenceRequiredMarker\.hidden = isHr99/);
  assert.match(pagesApp, /function resetForm\(\)[\s\S]*?formElement\.reset\(\)[\s\S]*?applyModelRules\(\)/, 'reset mora vratiti obveznost i zvjezdicu za zadani model HR00');
  for (const id of optionalFields) {
    const labelMatch = html.match(new RegExp(`<label[^>]*for=\"${id}\"[^>]*>([\\s\\S]*?)<\\/label>`));
    assert.ok(labelMatch, `labela za ${id} mora postojati`);
    assert.doesNotMatch(labelMatch[1], /field__required/, `${id} mora ostati bez zvjezdice`);
  }
});

test('zvjezdica koristi semantičku boju pogreške u obje teme', async () => {
  const css = await read('../src/styles.css');
  assert.match(css, /\.field__required\s*\{[^}]*color:\s*var\(--danger\)/s);
  assert.match(css, /\.field-legend span\s*\{[^}]*color:\s*var\(--danger\)/s);
});

test('status prepoznavanja banke koristi ispravno hrvatsko sklanjanje u Reactu i Pages inačici', async () => {
  const app = await read('../src/App.jsx');
  const pagesApp = await read('../site/app.js');
  assert.match(app, /formatCroatianCharacterNoun\(bankRecognition\.remaining\)/);
  assert.match(pagesApp, /formatCroatianCharacterNoun\(recognition\.remaining\)/);
  assert.doesNotMatch(app, /remaining === 1/);
  assert.doesNotMatch(pagesApp, /remaining === 1/);
});
