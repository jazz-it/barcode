/**
 * Provjera poziva na broj prema HUB/FINA pregledu modela (primjena 1. 4. 2022.).
 * Podaci su namjerno ograničeni na opće modele HR00–HR18 i HR99.
 * Modeli namijenjeni posebnim proračunskim/fina postupcima ili jednoj banci
 * nisu ponuđeni kao generički odabir.
 */

export const PAYMENT_MODELS = [
  { code: 'HR00', label: 'HR00 — bez kontrolne znamenke' },
  { code: 'HR01', label: 'HR01 — jedna kontrolna znamenka za cijeli poziv' },
  { code: 'HR02', label: 'HR02 — kontrola podataka P2 i P3' },
  { code: 'HR03', label: 'HR03 — kontrola svakog podatka zasebno' },
  { code: 'HR04', label: 'HR04 — kontrola podataka P1 i P3' },
  { code: 'HR05', label: 'HR05 — kontrola P1; uvjetna kontrola P2' },
  { code: 'HR06', label: 'HR06 — zajednička kontrola P2 i P3' },
  { code: 'HR07', label: 'HR07 — kontrola podatka P2' },
  { code: 'HR08', label: 'HR08 — zajednička kontrola P1/P2 i zasebna P3' },
  { code: 'HR09', label: 'HR09 — zajednička kontrola P1 i P2' },
  { code: 'HR10', label: 'HR10 — kontrola P1 i zajednička P2/P3' },
  { code: 'HR11', label: 'HR11 — zasebna kontrola P1 i P2' },
  { code: 'HR12', label: 'HR12 — JMBG (13 znamenaka u P1)' },
  { code: 'HR13', label: 'HR13 — P1 od 10 znamenaka, počinje znamenkom 3' },
  { code: 'HR14', label: 'HR14 — kontrola MOD10 (model vezan uz Zabu)' },
  { code: 'HR15', label: 'HR15 — fiksne duljine P1 (8) i P2 (11)' },
  { code: 'HR16', label: 'HR16 — fiksne duljine P1/P2/P3 (5/4/8)' },
  { code: 'HR17', label: 'HR17 — ISO 7064 (11,10) za P1' },
  { code: 'HR18', label: 'HR18 — MOD11P7 za P1' },
  { code: 'HR99', label: 'HR99 — bez poziva na broj' }
];

const MAX_PARTS = 3;
const MAX_REFERENCE_LENGTH = 22;
const MAX_VARIABLE_PART_LENGTH = 12;

function mod11Ini(value) {
  const digits = value.slice(0, -1);
  const supplied = Number(value.at(-1));
  let sum = 0;
  let weight = 2;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight += 1;
  }

  const remainder = sum % 11;
  const expected = remainder === 0 || remainder === 1 ? 0 : 11 - remainder;
  return supplied === expected;
}

function mod11Jmb(value) {
  if (value.length !== 13 || /^([0-9])\1+$/.test(value)) return false;

  let sum = 0;
  let weight = 1;
  for (let i = value.length - 1; i >= 0; i -= 1) {
    sum += Number(value[i]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }
  return sum % 11 === 0;
}

function mod11P7(value) {
  if (value.length < 2 || value[0] !== '3') return false;

  const digits = value.slice(0, -1);
  const supplied = Number(value.at(-1));
  let sum = 0;
  let weight = 2;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }

  const remainder = sum % 11;
  const expected = remainder === 0 ? 5 : remainder === 1 ? 0 : 11 - remainder;
  return supplied === expected;
}

/** ISO 7064 MOD 11,10 (1983), kako ga opisuje HUB/FINA dokument. */
function iso7064Mod11_10(value) {
  if (value.length < 2) return false;
  let p = 10;

  for (const char of value.slice(0, -1)) {
    let s = (Number(char) + p) % 10;
    if (s === 0) s = 10;
    p = (s * 2) % 11;
  }

  const expected = (11 - p) % 10;
  return Number(value.at(-1)) === expected;
}

/** MOD10ZB: kontrolna znamenka je ostatak zbroja ponderiranih znamenaka. */
function mod10Zaba(value) {
  if (value.length < 2) return false;
  const digits = value.slice(0, -1);
  let sum = 0;
  let weight = 1;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight = weight === 1 ? 2 : 1;
  }

  return Number(value.at(-1)) === sum % 10;
}

/** MOD10 za model HR15: 10 - ostatak, a ostatak 0 daje kontrolnu znamenku 0. */
function mod10Hr15(value) {
  if (value.length < 2) return false;
  const digits = value.slice(0, -1);
  let sum = 0;
  let weight = 2;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight = weight === 2 ? 1 : 2;
  }

  const remainder = sum % 10;
  const expected = remainder === 0 ? 0 : 10 - remainder;
  return Number(value.at(-1)) === expected;
}

const MODELS = {
  HR00: { min: 1, max: 3, lengths: [12, 12, 12] },
  HR01: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 1, 2, 'mod11ini']] },
  HR02: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[1, 'mod11ini'], [2, 'mod11ini']] },
  HR03: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'mod11ini'], [1, 'mod11ini'], [2, 'mod11ini']] },
  HR04: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'mod11ini'], [2, 'mod11ini']] },
  HR05: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'mod11ini']] },
  HR06: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[1, 2, 'mod11ini']] },
  HR07: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[1, 'mod11ini']] },
  HR08: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 1, 'mod11ini'], [2, 'mod11ini']] },
  HR09: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 1, 'mod11ini']] },
  HR10: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'mod11ini'], [1, 2, 'mod11ini']] },
  HR11: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'mod11ini'], [1, 'mod11ini']] },
  HR12: { min: 1, max: 3, lengths: [13, 12, 12], exact: { 0: 13 }, custom: { 0: 'mod11jmb' } },
  HR13: { min: 1, max: 3, lengths: [10, 12, 12], exact: { 0: 10 }, custom: { 0: 'mod11p7' } },
  HR14: { min: 1, max: 3, lengths: [10, 12, 12], exact: { 0: 10 }, custom: { 0: 'mod10zaba' } },
  HR15: { min: 1, max: 2, lengths: [8, 11], exact: { 0: 8, 1: 11 }, custom: { 0: 'mod10hr15', 1: 'mod10hr15' } },
  HR16: { min: 3, max: 3, lengths: [5, 4, 8], exact: { 0: 5, 1: 4, 2: 8 }, checks: [[0, 'mod11ini'], [1, 'mod11ini']] },
  HR17: { min: 1, max: 3, lengths: [12, 12, 12], checks: [[0, 'iso7064']] },
  HR18: { min: 1, max: 3, lengths: [12, 12, 12], checks: [], custom: { 0: 'mod11p7' } }
};

const CHECKS = {
  mod11ini: mod11Ini,
  mod11jmb: mod11Jmb,
  mod11p7: mod11P7,
  iso7064: iso7064Mod11_10,
  mod10zaba: mod10Zaba,
  mod10hr15: mod10Hr15
};

function formatError(code, message) {
  return { valid: false, code, message };
}

/**
 * Provjerava format, broj elemenata, duljine i kontrolne znamenke.
 * Ulazni format: P1-P2-P3 (samo znamenke i razdjelnici '-').
 */
export function validateReference(model, rawReference) {
  const value = String(rawReference ?? '').trim();
  const selectedModel = String(model ?? '').toUpperCase();

  if (!PAYMENT_MODELS.some((item) => item.code === selectedModel)) {
    return formatError('unknown-model', 'Odaberite podržani model poziva na broj.');
  }

  if (selectedModel === 'HR99') {
    return value === ''
      ? { valid: true, message: '' }
      : formatError('hr99-not-empty', 'HR99 ne dopušta poziv na broj.');
  }

  if (!value) return formatError('reference-required', 'Unesite poziv na broj ili odaberite HR99.');
  if (value.length > MAX_REFERENCE_LENGTH) {
    return formatError('reference-too-long', 'Poziv na broj smije imati najviše 22 znaka.');
  }
  if (!/^[0-9]+(?:-[0-9]+){0,2}$/.test(value)) {
    return formatError('reference-format', 'Koristite samo znamenke i crtice između podataka.');
  }

  const parts = value.split('-');
  const config = MODELS[selectedModel];
  if (!config) return formatError('unsupported-model', 'Model nije podržan u ovom obrascu.');
  if (parts.length < config.min || parts.length > config.max || parts.length > MAX_PARTS) {
    return formatError('reference-parts', `${selectedModel} dopušta ${config.min === config.max ? config.min : `${config.min}–${config.max}`} podatka.`);
  }

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const maxLength = config.lengths[index] ?? MAX_VARIABLE_PART_LENGTH;
    if (part.length > maxLength) {
      return formatError('part-too-long', `${selectedModel}: P${index + 1} smije imati najviše ${maxLength} znamenaka.`);
    }
    if (config.exact?.[index] && part.length !== config.exact[index]) {
      return formatError('part-length', `${selectedModel}: P${index + 1} mora imati ${config.exact[index]} znamenaka.`);
    }
  }

  // HUB/FINA za pojedine modele definira i način rastavljanja broja:
  // vodeće nule u P2/P3 mijenjaju poziciju kontrolne znamenke u spojenom nizu.
  const noLeadingZero = {
    HR06: parts.length === 3 ? [2] : [],
    HR08: parts.length >= 2 ? [1] : [],
    HR09: parts.length >= 2 ? [1] : [],
    HR10: parts.length === 3 ? [2] : []
  }[selectedModel] ?? [];
  for (const index of noLeadingZero) {
    if (parts[index]?.startsWith('0')) {
      return formatError('leading-zero', `${selectedModel}: P${index + 1} ne smije počinjati nulom.`);
    }
  }

  for (const checkGroup of config.checks ?? []) {
    const algorithm = checkGroup.at(-1);
    const indices = checkGroup.slice(0, -1);
    const included = indices.filter((index) => index < parts.length);
    if (included.length === 0) continue;
    const sequence = included.map((index) => parts[index]).join('');
    if (!CHECKS[algorithm](sequence)) {
      const target = included.length > 1
        ? included.map((index) => `P${index + 1}`).join('+')
        : `P${included[0] + 1}`;
      return formatError('check-digit', `${selectedModel}: kontrolna znamenka za ${target} nije ispravna.`);
    }
  }

  for (const [indexText, algorithm] of Object.entries(config.custom ?? {})) {
    const index = Number(indexText);
    if (index >= parts.length) continue;
    if (!CHECKS[algorithm](parts[index])) {
      return formatError('check-digit', `${selectedModel}: kontrolna znamenka za P${index + 1} nije ispravna.`);
    }
  }

  // HR05 P2 može biti običan podatak ili OIB od 11 znamenaka s ISO 7064 kontrolom.
  // Ako je upisan u OIB-formatu, kontrolna znamenka mora biti ispravna.
  if (selectedModel === 'HR05' && parts[1]?.length === 11 && !iso7064Mod11_10(parts[1])) {
    return formatError('hr05-oib', 'HR05: kontrolna znamenka OIB-a u P2 nije ispravna.');
  }

  return { valid: true, message: '' };
}
