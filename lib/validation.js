import { PAYMENT_MODELS, validateReference } from './payment-models.js?v=2.4.24';
import { HUB3A_CURRENCIES } from '../data/currencies.js?v=2.4.24';
import { PURPOSE_CODES } from '../data/purpose-codes.js?v=2.4.24';

export { PAYMENT_MODELS, validateReference };

export { HUB3A_CURRENCIES };

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFC')
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .toUpperCase();
}

export function normalizeIban(value) {
  return String(value ?? '').replace(/[\s\u00a0]/g, '').toUpperCase();
}

/** IBAN MOD 97-10 provjera bez konverzije velikog broja u Number. */
export function validateCroatianIban(value) {
  const iban = normalizeIban(value);
  if (!/^HR\d{19}$/.test(iban)) {
    return { valid: false, message: 'Hrvatski IBAN mora imati 21 znak (HR + 19 znamenaka).' };
  }

  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  const expanded = [...rearranged].map((char) => /[A-Z]/.test(char)
    ? String(char.charCodeAt(0) - 55)
    : char).join('');
  let remainder = 0;
  for (const digit of expanded) remainder = (remainder * 10 + Number(digit)) % 97;

  return remainder === 1
    ? { valid: true, message: '' }
    : { valid: false, message: 'Kontrolne znamenke IBAN-a nisu ispravne.' };
}

/**
 * Iznos u EUR pretvara u niz centi bez floating-point pogrešaka.
 * Prihvaća npr. 1234,56; 1234.56; 1.234,56 i 1,234.56.
 */
export function parseEuroAmount(input) {
  const value = String(input ?? '').trim().replace(/[\s\u00a0]/g, '');
  if (!value) return { valid: false, message: 'Unesite iznos.' };
  if (!/^[0-9.,]+$/.test(value)) {
    return { valid: false, message: 'Iznos mora sadržavati samo znamenke i decimalni separator.' };
  }

  const commaCount = (value.match(/,/g) ?? []).length;
  const dotCount = (value.match(/\./g) ?? []).length;
  let integerPart = value;
  let fractionPart = '';

  if (commaCount && dotCount) {
    // Kada su prisutna oba separatora, zadnji je decimalni, a drugi označava tisućice.
    const decimalSeparator = value.lastIndexOf(',') > value.lastIndexOf('.') ? ',' : '.';
    const thousandsSeparator = decimalSeparator === ',' ? '.' : ',';
    const splitAt = value.lastIndexOf(decimalSeparator);
    integerPart = value.slice(0, splitAt);
    fractionPart = value.slice(splitAt + 1);
    const groups = integerPart.split(thousandsSeparator);
    if (groups.length < 2 || !/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((part) => !/^\d{3}$/.test(part))) {
      return { valid: false, message: 'Provjerite grupiranje tisućica.' };
    }
    integerPart = groups.join('');
    if (integerPart.includes(',') || integerPart.includes('.')) {
      return { valid: false, message: 'Iznos sadrži neispravno grupiranje.' };
    }
  } else if (commaCount || dotCount) {
    const separator = commaCount ? ',' : '.';
    const count = commaCount || dotCount;
    if (count > 1) {
      const groups = value.split(separator);
      if (/^\d{1,3}$/.test(groups[0]) && groups.slice(1).every((part) => /^\d{3}$/.test(part))) {
        // Višestruki jednaki separatori tretiraju se kao razdjelnici tisućica.
        integerPart = groups.join('');
      } else {
        return { valid: false, message: 'Iznos sadrži više decimalnih separatora.' };
      }
    } else {
      const splitAt = value.indexOf(separator);
      integerPart = value.slice(0, splitAt);
      fractionPart = value.slice(splitAt + 1);
      // Točka s tri znamenke iza nje dopušta se kao grupiranje tisućica (npr. 1.234).
      // Zarez ostaje decimalni separator prema hrvatskom zapisu; tri decimale nisu dopuštene.
      if (separator === '.' && /^\d{1,3}$/.test(integerPart) && /^\d{3}$/.test(fractionPart)) {
        integerPart += fractionPart;
        fractionPart = '';
      }
    }
  }

  if (!/^\d+$/.test(integerPart) || (fractionPart !== '' && !/^\d{1,2}$/.test(fractionPart))) {
    return { valid: false, message: 'Iznos mora imati najviše dvije decimale.' };
  }

  integerPart = integerPart.replace(/^0+(?=\d)/, '');
  if (integerPart.length > 13) {
    return { valid: false, message: 'Iznos prelazi najveći dopušteni iznos za HUB3A.' };
  }

  const decimalPart = fractionPart.padEnd(2, '0');
  const cents = `${integerPart}${decimalPart}`;
  if (/^0+$/.test(cents)) return { valid: false, message: 'Iznos mora biti veći od nule.' };
  return {
    valid: true,
    cents: cents.padStart(15, '0'),
    normalized: `${integerPart},${decimalPart}`
  };
}

const HUB_FIELD_PATTERN = /^[0-9A-ZČĆĐŠŽQWXY ,.:+?'\-/()]*$/u;

export function formatCroatianCharacterNoun(count) {
  const absoluteCount = Math.abs(count);
  const lastTwoDigits = absoluteCount % 100;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'znakova';

  const lastDigit = absoluteCount % 10;
  if (lastDigit === 1) return 'znak';
  if (lastDigit >= 2 && lastDigit <= 4) return 'znaka';
  return 'znakova';
}

function minimumLengthMessage(label, minLength) {
  return `${label}: unesite najmanje ${minLength} ${formatCroatianCharacterNoun(minLength)}.`;
}

export function validateHubText(value, maxLength, label, { required = true, minLength = 1 } = {}) {
  const text = normalizeText(value);
  if (text.length === 0) return required ? minimumLengthMessage(label, minLength) : '';
  // Minimalna duljina vrijedi i za neobvezna polja čim ih korisnik počne ispunjavati.
  if (text.length < minLength) return minimumLengthMessage(label, minLength);
  if (text.length > maxLength) return `${label}: najviše ${maxLength} znakova.`;
  if (!HUB_FIELD_PATTERN.test(text)) return `${label}: sadrži znak koji HUB3A ne podržava.`;
  return '';
}

export function validatePostalPair(postalCode, city, knownPlaces = []) {
  const code = String(postalCode ?? '').trim();
  const place = normalizeText(city);
  if (!/^\d{5}$/.test(code)) return 'Poštanski broj mora imati 5 znamenaka.';
  if (!place) return 'Unesite mjesto.';
  const cityError = validateHubText(place, 27, 'Mjesto', { minLength: 2 });
  if (cityError) return cityError;

  // U početnom paketu šifrarnik može biti nepotpun. Poznatu kombinaciju ipak
  // provjeravamo: sprječavamo, primjerice, 10000 Split, ali ne blokiramo mjesto
  // koje još nije u lokalno dostupnom skupu.
  if (knownPlaces.length) {
    const codeIsKnown = knownPlaces.some((item) => item.postalCode === code);
    const cityIsKnown = knownPlaces.some((item) => (
      normalizeSearch(item.city) === normalizeSearch(place)
      || normalizeSearch(item.postalOffice) === normalizeSearch(place)
    ));
    const exactPairExists = knownPlaces.some((item) => (
      item.postalCode === code && (
        normalizeSearch(item.city) === normalizeSearch(place)
        || normalizeSearch(item.postalOffice) === normalizeSearch(place)
      )
    ));
    if (codeIsKnown && cityIsKnown && !exactPairExists) {
      return 'Poštanski broj i mjesto ne odgovaraju poznatoj kombinaciji u lokalnom šifrarniku.';
    }
  }

  return validateHubText(`${code} ${place}`, 27, 'Poštanski broj i mjesto');
}


function isPostalCityError(message) {
  return /^Mjesto(?: platitelja)?:|^Unesite mjesto\./.test(String(message ?? ''));
}

function validateOptionalPostalPair(postalCode, city, knownPlaces = []) {
  const code = String(postalCode ?? '').trim();
  const place = String(city ?? '').trim();
  if (!code && !place) return '';

  // Podaci o platitelju nisu obvezni. Kada se unese samo jedna strana adrese,
  // provjerava se samo ona; kada su unesene obje, provjerava se i njihova veza.
  if (code && place) return validatePostalPair(code, place, knownPlaces);
  if (code && !/^\d{5}$/.test(code)) {
    return 'Poštanski broj platitelja mora imati 5 znamenaka.';
  }
  if (place) return validateHubText(place, 27, 'Mjesto platitelja', { minLength: 2 });
  return '';
}

export function validateStepOne(form, knownPlaces = []) {
  const errors = {};
  const payer = [
    ['payerName', 30, 'Ime i prezime / naziv platitelja', 2],
    ['payerAddress', 27, 'Adresa platitelja', 3]
  ];
  for (const [key, limit, label, minLength] of payer) {
    const error = validateHubText(form[key], limit, label, { required: false, minLength });
    if (error) errors[key] = error;
  }
  const postalError = validateOptionalPostalPair(form.payerPostalCode, form.payerCity, knownPlaces);
  if (postalError) errors[isPostalCityError(postalError) ? 'payerCity' : 'payerPostalCode'] = postalError;
  return errors;
}

export function validateStepTwo(form, knownPlaces = []) {
  const errors = {};
  const fields = [
    ['recipientName', 25, 'Ime i prezime / naziv primatelja', 2],
    ['recipientAddress', 25, 'Adresa primatelja', 3]
  ];
  for (const [key, limit, label, minLength] of fields) {
    const error = validateHubText(form[key], limit, label, { minLength });
    if (error) errors[key] = error;
  }
  const postalError = validatePostalPair(form.recipientPostalCode, form.recipientCity, knownPlaces);
  if (postalError) errors[isPostalCityError(postalError) ? 'recipientCity' : 'recipientPostalCode'] = postalError;
  const ibanError = validateCroatianIban(form.iban);
  if (!ibanError.valid) errors.iban = ibanError.message;
  return errors;
}

/**
 * Provjerava sve korake koji prethode ciljnom koraku. Vraća prvi korak s
 * pogreškama kako bi navigacija mogla prikazati upravo taj obrazac i fokusirati
 * prvo nevaljano polje. Platitelj je neobvezan, ali djelomično uneseni podaci
 * i dalje moraju biti međusobno valjani.
 */
export function validateBeforeStep(targetStep, form, knownPlaces = []) {
  const validators = [
    () => validateStepOne(form, knownPlaces),
    () => validateStepTwo(form, knownPlaces)
  ];

  for (let index = 0; index < Math.min(Math.max(0, targetStep), validators.length); index += 1) {
    const errors = validators[index]();
    if (Object.keys(errors).length) return { step: index, errors };
  }

  return null;
}

export function validateStepThree(form) {
  const errors = {};
  const currency = String(form.currency ?? '').trim().toUpperCase();
  if (!HUB3A_CURRENCIES.includes(currency)) {
    errors.currency = 'Za HUB 3A dopuštena je samo valuta EUR.';
  }

  const amount = parseEuroAmount(form.amount);
  if (!amount.valid) errors.amount = amount.message;

  const model = String(form.model ?? '').trim().toUpperCase();
  if (!PAYMENT_MODELS.some((item) => item.code === model)) {
    errors.model = 'Odaberite podržani model iz popisa.';
  } else {
    const reference = validateReference(model, form.reference);
    if (!reference.valid) errors.reference = reference.message;
  }

  const purposeCode = String(form.purposeCode ?? '').trim().toUpperCase();
  if (purposeCode && !PURPOSE_CODES.includes(purposeCode)) {
    errors.purposeCode = 'Odaberite valjanu četveroslovnu šifru namjene iz popisa.';
  }

  const descriptionError = validateHubText(form.description, 35, 'Opis plaćanja', { minLength: 3 });
  if (descriptionError) errors.description = descriptionError;
  return errors;
}

export function validateAll(form, { postalPlaces = [] } = {}) {
  return {
    ...validateStepOne(form, postalPlaces),
    ...validateStepTwo(form, postalPlaces),
    ...validateStepThree(form)
  };
}

function formatPostalLine(postalCode, city) {
  return [String(postalCode ?? '').trim(), normalizeText(city)]
    .filter(Boolean)
    .join(' ');
}

export function buildHub3ARecord(form, options = {}) {
  const errors = validateAll(form, options);
  if (Object.keys(errors).length) {
    const error = new Error('Nalog sadrži neispravne ili nepotpune podatke.');
    error.validationErrors = errors;
    throw error;
  }

  const amount = parseEuroAmount(form.amount);
  const model = String(form.model ?? '').trim().toUpperCase();
  const reference = String(form.reference ?? '').trim();
  const iban = normalizeIban(form.iban);
  const code = String(form.purposeCode || 'COST').toUpperCase();

  const lines = [
    'HRVHUB30',
    String(form.currency).trim().toUpperCase(),
    amount.cents,
    normalizeText(form.payerName),
    normalizeText(form.payerAddress),
    formatPostalLine(form.payerPostalCode, form.payerCity),
    normalizeText(form.recipientName),
    normalizeText(form.recipientAddress),
    `${String(form.recipientPostalCode).trim()} ${normalizeText(form.recipientCity)}`,
    iban,
    model,
    reference,
    code,
    normalizeText(form.description)
  ];

  return `${lines.join('\n')}\n`;
}

export function findBankByIban(iban, banks) {
  const normalized = normalizeIban(iban);
  if (!/^HR\d{19}$/.test(normalized)) return null;
  const leadingNumber = normalized.slice(4, 11);
  return banks.find((bank) => bank.code === leadingNumber) ?? null;
}

/**
 * Status prepoznavanja banke čim je unesen VBDI (HR + kontrolne znamenke + 7 znamenaka).
 * Ne čeka se potpuna kontrola IBAN-a jer je banka prepoznatljiva nakon 11 znakova.
 */
export function getBankRecognition(value, banks) {
  const iban = normalizeIban(value);
  if (!iban) return { status: 'empty', bank: null, remaining: 9 };
  if (iban.length < 11) {
    return { status: 'pending', bank: null, remaining: 11 - iban.length };
  }
  if (!/^HR\d{9}/.test(iban)) {
    return { status: 'unknown', bank: null, remaining: 0 };
  }
  const code = iban.slice(4, 11);
  const bank = banks.find((item) => item.code === code) ?? null;
  return bank
    ? { status: 'recognized', bank, code, remaining: 0 }
    : { status: 'unknown', bank: null, code, remaining: 0 };
}

export function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
