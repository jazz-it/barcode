import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import postalPlaces from '../src/data/postal-places.json' with { type: 'json' };
import { validateBeforeStep } from '../src/lib/validation.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

const VALID_FORM = {
  payerName: '', payerAddress: '', payerPostalCode: '', payerCity: '',
  recipientName: 'Primatelj d.o.o.', recipientAddress: 'Vukovarska 10',
  recipientPostalCode: '21000', recipientCity: 'Split',
  iban: 'HR8823600001000000013', amount: '', currency: 'EUR',
  purposeCode: 'COST', model: 'HR00', reference: '12345', description: ''
};

test('neobvezni platitelj ne blokira otvaranje primatelja ni plaćanja', () => {
  assert.equal(validateBeforeStep(1, VALID_FORM, postalPlaces), null);
  assert.equal(validateBeforeStep(2, VALID_FORM, postalPlaces), null);
});

test('djelomično uneseni nevaljani podaci platitelja zaustavljaju navigaciju na prvom koraku', () => {
  const blocked = validateBeforeStep(2, { ...VALID_FORM, payerPostalCode: '1000' }, postalPlaces);
  assert.equal(blocked?.step, 0);
  assert.match(blocked?.errors.payerPostalCode, /5 znamenaka/);
});

test('neispravni podaci primatelja blokiraju izravan pristup trećem koraku', () => {
  const blocked = validateBeforeStep(2, { ...VALID_FORM, iban: 'HR8823600001000000014' }, postalPlaces);
  assert.equal(blocked?.step, 1);
  assert.match(blocked?.errors.iban, /Kontrolne znamenke/);
});

test('treći korak ponovno se otključava kada su svi prethodni koraci valjani', () => {
  assert.equal(validateBeforeStep(2, VALID_FORM, postalPlaces), null);
});

test('React i statička verzija koriste istu provjeru preduvjeta za navigaciju', async () => {
  const react = await read('../src/App.jsx');
  const staticApp = await read('../site/app.js');
  assert.match(react, /1: !validateBeforeStep\(1, form, postalValidationPlaces\)/);
  assert.match(react, /2: !validateBeforeStep\(2, form, postalValidationPlaces\)/);
  assert.match(react, /if \(index !== step\) navigateToStep\(index\)/);
  assert.match(react, /disabled=\{index > step && !stepAvailability\[index\]\}/);
  assert.match(staticApp, /1: !validateBeforeStep\(1, form, postalValidationPlaces\)/);
  assert.match(staticApp, /2: !validateBeforeStep\(2, form, postalValidationPlaces\)/);
  assert.match(staticApp, /if \(index !== currentStep\) navigateToStep\(index\)/);
  assert.match(staticApp, /button\.disabled = index > currentStep && !isAvailable/);
});
