import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('React: klik na „Primatelj” iz neobveznog koraka platitelja pokreće istu validaciju kao „Nastavi”', async () => {
  const app = await read('../src/App.jsx');
  assert.match(app, /step === 0 && index === 1 \? 'is-available'/);
  assert.match(app, /else if \(step === 0 && index === 1\) \{[\s\S]*?moveNext\(\);/);
  assert.match(app, /disabled=\{index > step && !\(step === 0 && index === 1\)\}/);
  assert.match(app, /const moveNext = \(\) => \{[\s\S]*?validateStepOne\(form, postalValidationPlaces\)/);
  assert.doesNotMatch(app, /aria-controls=\{index === 0 \? 'payer-step'/, 'React ne smije upućivati aria-controls na uvjetno nemontirane panele');
});

test('statička verzija: „Primatelj” je aktivan samo iz prvog koraka i validira platitelja prije prijelaza', async () => {
  const app = await read('../site/app.js');
  const html = await read('../site/index.html');
  assert.match(app, /const canOpenNextStep = currentStep === 0 && index === 1/);
  assert.match(app, /button\.disabled = index > currentStep && !canOpenNextStep/);
  assert.match(app, /else if \(currentStep === 0 && index === 1 && validateCurrentStep\(\)\) \{[\s\S]*?showStep\(1\);/);
  assert.match(html, /data-step-nav="1" disabled aria-controls="recipient-step"/);
  assert.match(html, /data-step-panel="1" id="recipient-step"/);
  assert.match(html, /data-step-nav="2" disabled aria-controls="payment-step"/);
});

test('izravna navigacija ne otključava korak „Plaćanje” prije validacije primatelja', async () => {
  const react = await read('../src/App.jsx');
  const staticApp = await read('../site/app.js');
  assert.match(react, /disabled=\{index > step && !\(step === 0 && index === 1\)\}/);
  assert.match(staticApp, /button\.disabled = index > currentStep && !canOpenNextStep/);
  assert.match(staticApp, /currentStep === 0 && index === 1 && validateCurrentStep\(\)/);
  assert.match(staticApp, /if \(validateCurrentStep\(\)\) showStep\(currentStep \+ 1\)/);
});
