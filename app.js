import {
  buildHub3ARecord,
  getBankRecognition,
  normalizeSearch,
  PAYMENT_MODELS,
  validateAll,
  validateBeforeStep
} from './lib/validation.js?v=2.4.22';
import { banks, postalPlaces, postalOffices } from './data.js?v=2.4.22';
import { PURPOSE_CODE_OPTIONS as purposeCodeOptions } from './data/purpose-codes.js?v=2.4.22';
import { attachAutocomplete, buildPostalCityOptions, buildPostalOfficeOptions, filterAutocompleteOptions, filterPostalOfficeOptions } from './autocomplete.js?v=2.4.22';

const postalOfficeOptions = buildPostalOfficeOptions(postalPlaces, postalOffices);
const postalCityOptions = buildPostalCityOptions(postalPlaces, postalOffices);
const postalValidationPlaces = [...postalPlaces, ...postalOffices];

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
const autoFilledPostal = new Map();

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

function clearFieldError(id) {
  const errorElement = document.querySelector(`[data-error-for="${id}"]`);
  if (errorElement) errorElement.textContent = '';
  document.getElementById(id)?.removeAttribute('aria-invalid');
}

function clearPostalErrors(prefix) {
  clearFieldError(`${prefix}PostalCode`);
  clearFieldError(`${prefix}City`);
}

function applyPostalSelection(prefix, place) {
  setValue(`${prefix}PostalCode`, place.postalCode);
  setValue(`${prefix}City`, place.city);
  autoFilledPostal.set(`${prefix}PostalCode`, place.postalCode);
  autoFilledPostal.set(`${prefix}City`, place.city);
  clearPostalErrors(prefix);
  clearGeneratedResult();
  updateStepperAvailability();
}

function updatePostalCounterpart(input) {
  const id = input.id;
  const prefix = id.startsWith('payer') ? 'payer' : 'recipient';
  const isPostalCode = id.endsWith('PostalCode');
  const otherId = `${prefix}${isPostalCode ? 'City' : 'PostalCode'}`;
  const query = normalizeSearch(input.value);

  // Korisnik sada ručno mijenja ovo polje; više ga ne tretiramo kao automatski ispunjeno.
  autoFilledPostal.delete(id);
  const previousAutoValue = autoFilledPostal.get(otherId);
  if (previousAutoValue !== undefined && value(otherId) === previousAutoValue) {
    setValue(otherId, '');
  }
  autoFilledPostal.delete(otherId);

  if (!query) {
    clearFieldError(otherId);
    return;
  }

  const lookupPlaces = isPostalCode ? postalOfficeOptions : postalCityOptions;
  const matches = lookupPlaces.filter((item) => normalizeSearch(isPostalCode ? item.postalCode : item.city) === query);
  if (matches.length === 1) {
    const nextValue = isPostalCode ? matches[0].city : matches[0].postalCode;
    setValue(otherId, nextValue);
    autoFilledPostal.set(otherId, nextValue);
  } else if (matches.length > 1) {
    const counterpartValues = new Set(matches.map((item) => isPostalCode ? item.city : item.postalCode));
    if (counterpartValues.size === 1) {
      const nextValue = [...counterpartValues][0];
      setValue(otherId, nextValue);
      autoFilledPostal.set(otherId, nextValue);
    } else {
      const counterpartValue = value(otherId);
      const exactMatch = matches.find((item) => normalizeSearch(isPostalCode ? item.city : item.postalCode) === normalizeSearch(counterpartValue));
      if (exactMatch) autoFilledPostal.delete(otherId);
    }
  }

  // Nepoznata mjesta ostaju ručno unosiva; ne briše se ručno upisan par.
  clearFieldError(otherId);
}

function initAutocompletes() {
  document.querySelectorAll('[data-autocomplete]').forEach((input) => {
    const listbox = document.getElementById(input.getAttribute('aria-controls'));
    const source = input.dataset.autocomplete;
    const prefix = input.id.startsWith('payer') ? 'payer' : input.id.startsWith('recipient') ? 'recipient' : null;

    const optionsFor = (query) => {
      if (source === 'postal-code') {
        const digits = String(query ?? '').replace(/\D/g, '');
        return filterPostalOfficeOptions(postalOfficeOptions, query, digits.length > 0 && digits.length <= 2 ? 50 : 12);
      }
      if (source === 'city') {
        return filterAutocompleteOptions(postalCityOptions, query, (place) => `${place.city} ${place.postalCode}`, 8, (place) => place.city);
      }
      if (source === 'purpose-code') {
        return filterAutocompleteOptions(purposeCodeOptions, query, (item) => `${item.code} ${item.label}`, 8, (item) => item.code);
      }
      return filterAutocompleteOptions(PAYMENT_MODELS, query, (model) => `${model.code} ${model.label}`, 8);
    };

    const labelFor = (option) => {
      if (source === 'postal-code') return `${option.postalCode} — ${option.postalOffice}`;
      if (source === 'city') return `${option.city} — ${option.postalCode}`;
      return source === 'model' ? option.label : source === 'purpose-code' ? `${option.code} — ${option.label}` : option;
    };

    attachAutocomplete(input, {
      listbox,
      getOptions: optionsFor,
      getLabel: labelFor,
      getLimit: (query) => {
        if (source !== 'postal-code') return 8;
        const digits = String(query ?? '').replace(/\D/g, '');
        return digits.length > 0 && digits.length <= 2 ? 50 : 12;
      },
      onSelect: (option) => {
        if (source === 'postal-code' || source === 'city') {
          applyPostalSelection(prefix, option);
        } else if (source === 'purpose-code') {
          input.value = option.code;
          clearFieldError('purposeCode');
          clearGeneratedResult();
        } else {
          input.value = option.code;
          applyModelRules();
          clearFieldError('model');
          clearGeneratedResult();
        }
      }
    });
  });
}

function applyModelRules() {
  const modelInput = document.querySelector('#model');
  const referenceInput = document.querySelector('#reference');
  const referenceHint = document.querySelector('#reference-hint');
  const referenceRequiredMarker = document.querySelector('label[for="reference"] .field__required');
  const isHr99 = modelInput.value.toUpperCase() === 'HR99';
  referenceInput.disabled = isHr99;
  referenceInput.required = !isHr99;
  if (referenceRequiredMarker) referenceRequiredMarker.hidden = isHr99;
  if (isHr99) {
    referenceInput.value = '';
    referenceHint.textContent = 'Model HR99 ne koristi poziv na broj.';
    clearFieldError('reference');
  } else {
    referenceHint.textContent = 'Ako poziv ima više dijelova, odvojite ih crticom (-).';
  }
}

function initializeTheme() {
  const toggle = document.querySelector('#theme-toggle');
  let theme = 'light';
  try {
    theme = localStorage.getItem('hub3a-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    // Privatni način preglednika može onemogućiti localStorage; tema i dalje radi u memoriji.
  }

  const apply = () => {
    document.documentElement.dataset.theme = theme;
    toggle.setAttribute('aria-pressed', String(theme === 'dark'));
    toggle.setAttribute('aria-label', theme === 'dark' ? 'Uključi svijetli način' : 'Uključi tamni način');
    toggle.querySelector('.theme-toggle__icon').textContent = theme === 'dark' ? '☀' : '☾';
    toggle.querySelector('.theme-toggle__label').textContent = theme === 'dark' ? 'Svijetli prikaz' : 'Tamni prikaz';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101923' : '#f6f7fb');
  };

  apply();
  toggle.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('hub3a-theme', theme); } catch { /* Ne blokiraj promjenu teme. */ }
    apply();
  });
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

function updateStepperAvailability() {
  const form = readForm();
  const canOpen = {
    1: !validateBeforeStep(1, form, postalValidationPlaces),
    2: !validateBeforeStep(2, form, postalValidationPlaces)
  };

  stepButtons.forEach((button, index) => {
    const isAvailable = index > currentStep && Boolean(canOpen[index]);
    button.classList.toggle('is-available', isAvailable);
    button.disabled = index > currentStep && !isAvailable;
  });
}

function showStep(nextStep) {
  currentStep = Math.max(0, Math.min(2, nextStep));
  formElement.classList.remove('form-card--step-0', 'form-card--step-1', 'form-card--step-2');
  formElement.classList.add(`form-card--step-${currentStep}`);
  panels.forEach((panel, index) => panel.classList.toggle('is-hidden', index !== currentStep));
  stepButtons.forEach((button, index) => {
    button.classList.toggle('is-current', index === currentStep);
    button.classList.toggle('is-complete', index < currentStep);
    button.removeAttribute('aria-current');
    if (index === currentStep) button.setAttribute('aria-current', 'step');
    button.querySelector('.stepper__number').textContent = index < currentStep ? '✓' : String(index + 1);
  });
  updateStepperAvailability();
  panels[currentStep].querySelector('h2')?.focus();
  clearGlobalError();
}

function navigateToStep(targetStep) {
  if (targetStep <= currentStep) {
    clearErrors();
    showStep(targetStep);
    return true;
  }

  const blocked = validateBeforeStep(targetStep, readForm(), postalValidationPlaces);
  if (blocked) {
    clearErrors();
    showStep(blocked.step);
    showErrors(blocked.errors);
    panels[blocked.step].querySelector('[aria-invalid="true"]')?.focus();
    return false;
  }

  clearErrors();
  showStep(targetStep);
  return true;
}

function clearGlobalError() {
  globalError.textContent = '';
  globalError.classList.add('is-hidden');
}

function updateBankMatch() {
  const recognition = getBankRecognition(value('iban'), banks);
  const match = document.querySelector('#bank-match');
  const text = document.querySelector('#bank-status-text');
  if (recognition.status === 'empty') {
    match.classList.add('is-hidden');
    text.textContent = '';
    return;
  }

  match.classList.remove('is-hidden');
  match.dataset.status = recognition.status;
  if (recognition.status === 'pending') {
    text.textContent = `Prepoznata banka: unesite još ${recognition.remaining} ${recognition.remaining === 1 ? 'znak' : 'znakova'} IBAN-a.`;
  } else if (recognition.status === 'recognized') {
    text.textContent = `Prepoznata banka: ${recognition.bank.name} (VBDI ${recognition.bank.code}).`;
  } else {
    text.textContent = 'Prepoznata banka: banka nije prepoznata.';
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
  const success = renderer.draw(byteString, canvas, 3, 4, 4, 9);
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
    navigateToStep(currentStep + 1);
    return;
  }
  const form = readForm();
  const errors = validateAll(form, { postalPlaces: postalValidationPlaces });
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
    const record = buildHub3ARecord(form, { postalPlaces: postalValidationPlaces });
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
    navigateToStep(currentStep + 1);
  }));
  document.querySelectorAll('[data-back]').forEach((button) => button.addEventListener('click', () => {
    clearErrors();
    showStep(currentStep - 1);
  }));
  stepButtons.forEach((button) => button.addEventListener('click', () => {
    const index = Number(button.dataset.stepNav);
    if (index !== currentStep) navigateToStep(index);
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
        applyModelRules();
        clearFieldError('reference');
        clearFieldError('model');
      } else if (input.id === 'reference') {
        document.querySelector('[data-error-for="reference"]').textContent = '';
        input.removeAttribute('aria-invalid');
      }
      clearGeneratedResult();
      updateStepperAvailability();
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
  autoFilledPostal.clear();
  clearErrors();
  clearGeneratedResult();
  rawData.textContent = '';
  rawToggle.textContent = 'Prikaži sirovi HUB3A zapis';
  rawToggle.setAttribute('aria-expanded', 'false');
  rawData.classList.add('is-hidden');
  applyModelRules();
  showStep(0);
  updateBankMatch();
}

function init() {
  initAutocompletes();
  initializeTheme();
  connectEvents();
  updateBankMatch();
  showStep(0);
}

init();
