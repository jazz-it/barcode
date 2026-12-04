import {
  buildHub3ARecord,
  findBankByIban,
  normalizeIban,
  normalizeSearch,
  PAYMENT_MODELS,
  validateAll,
  validateCroatianIban,
  validateStepOne,
  validateStepTwo,
  validateStepThree
} from './lib/validation.js';
import { banks, postalPlaces, meta } from './data.js';
import { PURPOSE_CODES as purposeCodes } from './data/purpose-codes.js';

const formElement = document.querySelector('#payment-form');
const panels = [...document.querySelectorAll('[data-step-panel]')];
const stepButtons = [...document.querySelectorAll('[data-step-nav]')];
const errorFields = [...document.querySelectorAll('[data-error-for]')];
const canvas = document.querySelector('#barcode-canvas');
const resultCard = document.querySelector('#result-card');
const globalError = document.querySelector('#global-error');
const rawData = document.querySelector('#raw-data');
const rawToggle = document.querySelector('#toggle-raw');

let currentStep = 0;
let barcodeRecord = '';

const value = (id) => document.getElementById(id).value;
const setValue = (id, nextValue) => { document.getElementById(id).value = nextValue; };

function readForm() {
  return {
    payerName: value('payerName'),
    payerAddress: value('payerAddress'),
    payerPostalCode: value('payerPostalCode'),
    payerCity: value('payerCity'),
    recipientName: value('recipientName'),
    recipientAddress: value('recipientAddress'),
    recipientPostalCode: value('recipientPostalCode'),
    recipientCity: value('recipientCity'),
    iban: value('iban'),
    amount: value('amount'),
    currency: 'EUR',
    purposeCode: value('purposeCode'),
    model: value('model'),
    reference: value('reference'),
    description: value('description')
  };
}

function populateLists() {
  const postalCodes = [...new Set(postalPlaces.map((item) => item.postalCode))].sort();
  const cities = [...new Set(postalPlaces.map((item) => item.city))].sort((a, b) => a.localeCompare(b, 'hr'));
  document.querySelector('#postal-codes').innerHTML = postalCodes.map((item) => `<option value="${escapeAttribute(item)}"></option>`).join('');
  document.querySelector('#cities').innerHTML = cities.map((item) => `<option value="${escapeAttribute(item)}"></option>`).join('');
  document.querySelector('#purpose-code-list').innerHTML = purposeCodes.map((item) => `<option value="${escapeAttribute(item)}"></option>`).join('');
  document.querySelector('#model-list').innerHTML = PAYMENT_MODELS.map((item) => `<option value="${escapeAttribute(item.code)}" label="${escapeAttribute(item.label)}"></option>`).join('');
  // HUB 3A koristi isključivo EUR; popis je lokalni, bez mrežnog poziva.
}

function escapeAttribute(input) {
  return String(input).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function clearErrors() {
  errorFields.forEach((element) => { element.textContent = ''; });
  formElement.querySelectorAll('[aria-invalid="true"]').forEach((element) => element.removeAttribute('aria-invalid'));
}

function showErrors(errors) {
  clearErrors();
  for (const [key, message] of Object.entries(errors)) {
    const fieldName = key;
    const messageElement = document.querySelector(`[data-error-for="${fieldName}"]`);
    const inputElement = document.getElementById(fieldName);
    if (messageElement) messageElement.textContent = message;
    if (inputElement) inputElement.setAttribute('aria-invalid', 'true');
  }
}

function showStep(nextStep) {
  currentStep = Math.max(0, Math.min(2, nextStep));
  panels.forEach((panel, index) => panel.classList.toggle('is-hidden', index !== currentStep));
  stepButtons.forEach((button, index) => {
    button.classList.toggle('is-current', index === currentStep);
    button.classList.toggle('is-complete', index < currentStep);
    button.disabled = index > currentStep;
    button.removeAttribute('aria-current');
    if (index === currentStep) button.setAttribute('aria-current', 'step');
    button.querySelector('.stepper__number').textContent = index < currentStep ? '✓' : String(index + 1);
  });
  panels[currentStep].querySelector('h2')?.focus();
  clearGlobalError();
}

function clearGlobalError() {
  globalError.textContent = '';
  globalError.classList.add('is-hidden');
}

function validateCurrentStep() {
  const form = readForm();
  const errors = currentStep === 0
    ? validateStepOne(form, postalPlaces)
    : currentStep === 1
      ? validateStepTwo(form, postalPlaces)
      : validateStepThree(form);
  showErrors(errors);
  if (Object.keys(errors).length) {
    const firstInvalid = panels[currentStep].querySelector('[aria-invalid="true"]');
    firstInvalid?.focus();
    return false;
  }
  return true;
}

function updatePostalCounterpart(input) {
  const id = input.id;
  const prefix = id.startsWith('payer') ? 'payer' : 'recipient';
  const isPostalCode = id.endsWith('PostalCode');
  const otherId = `${prefix}${isPostalCode ? 'City' : 'PostalCode'}`;
  const query = normalizeSearch(input.value);
  if (!query) {
    setValue(otherId, '');
    const counterpartError = document.querySelector(`[data-error-for="${otherId}"]`);
    if (counterpartError) counterpartError.textContent = '';
    document.getElementById(otherId)?.removeAttribute('aria-invalid');
    return;
  }

  const matches = postalPlaces.filter((item) => normalizeSearch(isPostalCode ? item.postalCode : item.city) === query);
  if (matches.length === 1) {
    setValue(otherId, isPostalCode ? matches[0].city : matches[0].postalCode);
  } else if (matches.length > 1 && !isPostalCode) {
    const existing = value(otherId);
    const matching = matches.find((item) => item.postalCode === existing);
    setValue(otherId, matching ? matching.postalCode : '');
  } else {
    setValue(otherId, '');
  }
  const counterpartError = document.querySelector(`[data-error-for="${otherId}"]`);
  if (counterpartError) counterpartError.textContent = '';
  document.getElementById(otherId)?.removeAttribute('aria-invalid');
}

function updateBankMatch() {
  const iban = value('iban');
  const valid = validateCroatianIban(iban).valid;
  const bank = valid ? findBankByIban(normalizeIban(iban), banks) : null;
  const match = document.querySelector('#bank-match');
  const unknown = document.querySelector('#bank-unknown');
  match.classList.toggle('is-hidden', !bank);
  unknown.classList.toggle('is-hidden', !valid || Boolean(bank));
  if (bank) {
    document.querySelector('#bank-name').textContent = bank.name;
    document.querySelector('#bank-code').textContent = `VBDI ${bank.code}`;
  }
}

function clearGeneratedResult() {
  barcodeRecord = '';
  resultCard.classList.add('is-hidden');
  clearGlobalError();
}

function drawBarcode(record) {
  const renderer = window.PDF417;
  if (!canvas || !renderer || typeof renderer.draw !== 'function') {
    globalError.textContent = 'Biblioteka za PDF417 nije učitana. Osvježite stranicu.';
    globalError.classList.remove('is-hidden');
    return false;
  }
  // HUB3A propisuje UTF-8 bajtove, ne UTF-16 kodne jedinice JavaScripta.
  const utf8Bytes = new TextEncoder().encode(record);
  const byteString = Array.from(utf8Bytes, (byte) => String.fromCharCode(byte)).join('');
  const success = renderer.draw(byteString, canvas, 3, 4, window.devicePixelRatio || 1, 9);
  if (success === false) {
    globalError.textContent = 'Zapis je predugačak za PDF417 barkod.';
    globalError.classList.remove('is-hidden');
    return false;
  }
  return true;
}

function generate(event) {
  event.preventDefault();
  if (currentStep < 2) {
    if (validateCurrentStep()) showStep(currentStep + 1);
    return;
  }
  const form = readForm();
  const errors = validateAll(form, { postalPlaces });
  showErrors(errors);
  if (Object.keys(errors).length) {
    const firstKey = Object.keys(errors)[0];
    const step = ['payerName', 'payerAddress', 'payerPostalCode', 'payerCity'].includes(firstKey)
      ? 0
      : ['recipientName', 'recipientAddress', 'recipientPostalCode', 'recipientCity', 'iban'].includes(firstKey)
        ? 1
        : 2;
    showStep(step);
    showErrors(errors);
    panels[step].querySelector('[aria-invalid="true"]')?.focus();
    globalError.textContent = 'Provjerite označena polja; barkod nije generiran.';
    globalError.classList.remove('is-hidden');
    return;
  }

  try {
    const record = buildHub3ARecord(form, { postalPlaces });
    if (!drawBarcode(record)) return;
    barcodeRecord = record;
    rawData.textContent = record;
    rawToggle.textContent = 'Prikaži sirovi HUB3A zapis';
    rawToggle.setAttribute('aria-expanded', 'false');
    rawData.classList.add('is-hidden');
    document.querySelector('#copy-record').textContent = 'Kopiraj HUB3A zapis';
    resultCard.classList.remove('is-hidden');
    document.querySelector('#result-title')?.focus({ preventScroll: true });
    clearGlobalError();
    resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    globalError.textContent = error.message || 'Barkod nije moguće generirati.';
    globalError.classList.remove('is-hidden');
  }
}

function connectEvents() {
  document.querySelectorAll('[data-next]').forEach((button) => button.addEventListener('click', () => {
    if (validateCurrentStep()) showStep(currentStep + 1);
  }));
  document.querySelectorAll('[data-back]').forEach((button) => button.addEventListener('click', () => {
    clearErrors();
    showStep(currentStep - 1);
  }));
  stepButtons.forEach((button) => button.addEventListener('click', () => {
    const index = Number(button.dataset.stepNav);
    if (index < currentStep) showStep(index);
  }));

  formElement.addEventListener('submit', generate);
  formElement.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', () => {
      if (input.id === 'purposeCode' || input.id === 'model') {
        const cursor = input.selectionStart;
        input.value = input.value.toUpperCase();
        if (typeof cursor === 'number') input.setSelectionRange(cursor, cursor);
      }
      if (input.id === 'reference') input.value = input.value.replace(/\s/g, '');
      if (input.id.endsWith('PostalCode') || input.id.endsWith('City')) updatePostalCounterpart(input);
      if (input.id === 'iban') updateBankMatch();
      const errorElement = document.querySelector(`[data-error-for="${input.id}"]`);
      if (errorElement) errorElement.textContent = '';
      input.removeAttribute('aria-invalid');
      if (input.id === 'model') {
        document.querySelector('[data-error-for="reference"]').textContent = '';
        document.querySelector('#reference').removeAttribute('aria-invalid');
        const referenceInput = document.querySelector('#reference');
        const referenceHint = document.querySelector('#reference-hint');
        const isHr99 = input.value.toUpperCase() === 'HR99';
        referenceInput.disabled = isHr99;
        if (isHr99) {
          referenceInput.value = '';
          referenceHint.textContent = 'Model HR99 ne koristi poziv na broj.';
          document.querySelector('[data-error-for="reference"]').textContent = '';
          referenceInput.removeAttribute('aria-invalid');
        } else {
          referenceHint.textContent = 'Ako poziv ima više dijelova, odvojite ih crticom (-).';
        }
        document.querySelector('[data-error-for="model"]').textContent = '';
        input.removeAttribute('aria-invalid');
      } else if (input.id === 'reference') {
        document.querySelector('[data-error-for="reference"]').textContent = '';
        input.removeAttribute('aria-invalid');
      }
      clearGeneratedResult();
    });
  });

  document.querySelector('#download-png').addEventListener('click', () => {
    if (!barcodeRecord) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        globalError.textContent = 'PNG nije moguće pripremiti u ovom pregledniku.';
        globalError.classList.remove('is-hidden');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hub3a-pdf417.png';
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  });

  document.querySelector('#copy-record').addEventListener('click', async () => {
    if (!barcodeRecord) return;
    try {
      await navigator.clipboard.writeText(barcodeRecord);
      document.querySelector('#copy-record').textContent = 'Zapis kopiran ✓';
    } catch {
      rawData.classList.remove('is-hidden');
      rawToggle.textContent = 'Sakrij sirovi HUB3A zapis';
      rawToggle.setAttribute('aria-expanded', 'true');
      globalError.textContent = 'Kopiranje nije dopušteno. Označite i kopirajte tekst iz pregleda zapisa.';
      globalError.classList.remove('is-hidden');
    }
  });

  rawToggle.addEventListener('click', () => {
    const open = rawData.classList.toggle('is-hidden') === false;
    rawToggle.textContent = `${open ? 'Sakrij' : 'Prikaži'} sirovi HUB3A zapis`;
    rawToggle.setAttribute('aria-expanded', String(open));
  });
  document.querySelector('#print').addEventListener('click', () => window.print());
  document.querySelector('#reset').addEventListener('click', resetForm);
}

function resetForm() {
  formElement.reset();
  clearErrors();
  clearGeneratedResult();
  rawData.textContent = '';
  rawToggle.textContent = 'Prikaži sirovi HUB3A zapis';
  rawToggle.setAttribute('aria-expanded', 'false');
  rawData.classList.add('is-hidden');
  document.querySelector('#reference').disabled = false;
  document.querySelector('#reference-hint').textContent = 'Ako poziv ima više dijelova, odvojite ih crticom (-).';
  showStep(0);
  updateBankMatch();
}

function init() {
  populateLists();
  connectEvents();
  updateBankMatch();
  document.querySelector('#data-notice').textContent = meta.postalPlaces.status === 'seed'
    ? 'Lokalni poštanski šifrarnik trenutačno sadrži početni skup odredišta. Za potpuni šifrarnik Hrvatske pošte pokrenite postupak ažuriranja iz dokumentacije.'
    : '';
  if (!meta.postalPlaces.status || meta.postalPlaces.status !== 'seed') {
    document.querySelector('#data-notice').classList.add('is-hidden');
  }
}

init();
