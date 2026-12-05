import test from 'node:test';
import assert from 'node:assert/strict';
import { PURPOSE_CODES, PURPOSE_CODE_LABELS, PURPOSE_CODE_OPTIONS } from '../src/data/purpose-codes.js';
import { filterAutocompleteOptions } from '../src/lib/autocomplete.js';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('svaka dopuštena šifra namjene ima hrvatski HUB naziv', () => {
  assert.equal(PURPOSE_CODE_OPTIONS.length, PURPOSE_CODES.length);
  assert.deepEqual(PURPOSE_CODE_OPTIONS.map((item) => item.code), PURPOSE_CODES);
  assert.ok(PURPOSE_CODES.every((code) => PURPOSE_CODE_LABELS[code] && PURPOSE_CODE_LABELS[code].trim()));
  assert.deepEqual(Object.keys(PURPOSE_CODE_LABELS).sort(), [...PURPOSE_CODES].sort());
});

test('autocomplete prikazuje šifru i naziv, a pretraživanje obuhvaća oboje', async () => {
  const react = await read('../src/App.jsx');
  const staticApp = await read('../site/app.js');
  assert.match(react, /getOptionSearchText=\{\(item\) => `\$\{item\.code\} \$\{item\.label\}`\}/);
  assert.match(react, /getOptionLabel=\{\(item\) => `\$\{item\.code\} — \$\{item\.label\}`\}/);
  assert.match(staticApp, /filterAutocompleteOptions\(purposeCodeOptions, query, \(item\) => `\$\{item\.code\} \$\{item\.label\}`/);
  assert.match(staticApp, /source === 'purpose-code' \? `\$\{option\.code\} — \$\{option\.label\}`/);
  assert.match(react, /onSelect=\{\(item\) => updateForm\('purposeCode', item\.code\)\}/);
  assert.match(react, /maxLength=\{80\}/);
  const html = await read('../site/index.html');
  assert.match(html, /id="purposeCode"[^>]*maxlength="80"/);
  assert.match(staticApp, /input\.value = option\.code/);
});


test('pretraživanje po punom hrvatskom nazivu pronalazi odgovarajuću šifru', () => {
  const matches = filterAutocompleteOptions(
    PURPOSE_CODE_OPTIONS,
    'Troškovi',
    (item) => `${item.code} ${item.label}`,
    8,
    (item) => item.code
  );
  const costOption = matches.find((item) => item.code === 'COST');
  assert.equal(costOption?.label, 'Troškovi');
});

test('ključni opisi odgovaraju HUB-ovu objavljenom popisu', () => {
  const find = (code) => PURPOSE_CODE_OPTIONS.find((item) => item.code === code)?.label;
  assert.equal(find('COST'), 'Troškovi');
  assert.equal(find('SALA'), 'Plaće');
  assert.equal(find('ELEC'), 'Račun za električnu energiju');
  assert.equal(find('WTER'), 'Račun za vodu');
});
