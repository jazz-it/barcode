/** Pomoćne funkcije za normalizaciju zapisa iz XML-a Hrvatske pošte. */
const POSTAL_KEY = /^(pbr|ptt|zip|postcode|postalcode|brojpu)$|postanskibroj|brojpostanskogureda|postanskiured/;
const PLACE_KEY = /naselje|naselja|nazivmjesta|mjestonaziv|^mjesto$|^grad$|^city$|locality|town|settlement|^place$/;
const POSTAL_OFFICE_KEY = /^(nazivpu|nazivpostanskogureda|postoffice|postaloffice)$/;
const COUNTY_KEY = /^(zupanija|county)$/;

export function normalizeXmlKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function scalar(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of ['#text', 'value', 'Value', 'naziv', 'Naziv']) {
      if (typeof value[key] === 'string' || typeof value[key] === 'number') return String(value[key]).trim();
    }
  }
  return '';
}

function scalarValues(value) {
  if (Array.isArray(value)) return value.flatMap(scalarValues);
  const text = scalar(value);
  return text ? [text] : [];
}

function extractFiveDigitCode(value) {
  const match = String(value ?? '').match(/(?:^|\D)(\d{5})(?:\D|$)/);
  return match?.[1] ?? '';
}

function cleanPlaceName(value) {
  const cleaned = String(value ?? '')
    .replace(/\b\d{5}\b/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '')
    .trim();

  // XML Hrvatske pošte često sadrži nazive pisane velikim slovima. U sučelju
  // ih prikazujemo u čitljivom obliku, uz očuvanje dijakritičkih znakova.
  return cleaned
    .toLocaleLowerCase('hr-HR')
    .replace(/(^|[\s\-/'(])([\p{L}])/gu, (_match, separator, letter) => (
      `${separator}${letter.toLocaleUpperCase('hr-HR')}`
    ));
}

/**
 * Iz svakog zapisa Hrvatske pošte izdvaja:
 * - `city`: stvarno naselje (`naselje` u XML-u)
 * - `postalOffice`: naziv odredišnog poštanskog ureda (`nazivPu`)
 * - `postalCode`: poštanski broj odredišnog ureda (`brojPu`)
 *
 * Razlika je važna: više naselja može biti vezano uz isti poštanski ured.
 * Primjerice, 20207 je poštanski ured Mlini, a obuhvaća i druga naselja.
 */
export function extractPostalPlaces(parsed) {
  const output = [];

  const visit = (node) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const entries = Object.entries(node).filter(([key]) => !key.startsWith('@_'));
    const candidates = entries.map(([key, value]) => ({
      key: normalizeXmlKey(key),
      value
    }));

    const codes = candidates
      .filter((entry) => POSTAL_KEY.test(entry.key))
      .flatMap((entry) => scalarValues(entry.value))
      .map(extractFiveDigitCode)
      .filter(Boolean);
    const places = candidates
      .filter((entry) => PLACE_KEY.test(entry.key))
      .flatMap((entry) => scalarValues(entry.value))
      .map(cleanPlaceName)
      .filter((name) => name && !/^\d+$/.test(name));
    const postalOffices = candidates
      .filter((entry) => POSTAL_OFFICE_KEY.test(entry.key))
      .flatMap((entry) => scalarValues(entry.value))
      .map(cleanPlaceName)
      .filter(Boolean);
    const counties = candidates
      .filter((entry) => COUNTY_KEY.test(entry.key))
      .flatMap((entry) => scalarValues(entry.value))
      .map(cleanPlaceName)
      .filter(Boolean);

    if (codes.length && places.length) {
      for (const postalCode of codes) {
        for (const city of places) {
          if (city.length > 80) continue;
          output.push({
            postalCode,
            city,
            // Ne izvoditi naziv ureda iz naziva naselja. Ako XML ne sadrži
            // nazivPu, ostavi ga praznim kako ga autocomplete ne bi pogrešno
            // prikazao kao naziv poštanskog ureda (npr. Grdak umjesto Sokolovca).
            ...(postalOffices[0] ? { postalOffice: postalOffices[0] } : {}),
            ...(counties[0] ? { county: counties[0] } : {})
          });
        }
      }
    }

    for (const [, value] of entries) {
      if (value && typeof value === 'object') visit(value);
    }
  };

  visit(parsed);

  const unique = new Map();
  for (const place of output) {
    const key = `${place.postalCode}|${place.city.normalize('NFC').toLocaleLowerCase('hr-HR')}`;
    const previous = unique.get(key);
    if (!previous || (!previous.postalOffice && place.postalOffice)) {
      unique.set(key, {
        ...place,
        city: place.city.normalize('NFC'),
        ...(place.postalOffice ? { postalOffice: place.postalOffice.normalize('NFC') } : {}),
        ...(place.county ? { county: place.county.normalize('NFC') } : {})
      });
    }
  }

  return [...unique.values()].sort((a, b) => (
    a.postalCode.localeCompare(b.postalCode) || a.city.localeCompare(b.city, 'hr')
  ));
}

const OFFICE_NAME_KEY = /^(naziv|nazivpu|nazivpostanskogureda|postanskiured|postoffice|postaloffice|officeName)$/i;
const OFFICE_CITY_KEY = /^(mjesto|mjestopu|grad|city|town|locality|sjedište|sjediste)$/i;
const OFFICE_ADDRESS_KEY = /^(adresa|adresapu|address|ulica)$/i;
const COMBINED_OFFICE_KEY = /^(postanskiuredinadresa|postanskiuredadresa|officeandaddress)$/i;

/**
 * Izdvaja samostalni službeni popis „Poštanski ured” Hrvatske pošte.
 * Ovaj izvor koristimo za autocomplete po poštanskom broju; ne izvodimo
 * nazive ureda iz većeg skupa naselja jer jedno područje ima mnogo naselja.
 *
 * Podržava uobičajenu strukturu brojPu/nazivPu/mjesto/adresa te kombinirano
 * polje „poštanski ured i adresa” ako ga izvoz vrati u tom obliku.
 */
export function extractPostalOffices(parsed) {
  const output = [];

  const visit = (node) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const entries = Object.entries(node).filter(([key]) => !key.startsWith('@_'));
    const candidates = entries.map(([key, value]) => ({ key, normalizedKey: normalizeXmlKey(key), value }));
    const valuesFor = (pattern) => candidates
      .filter(({ normalizedKey }) => pattern.test(normalizedKey))
      .flatMap(({ value }) => scalarValues(value));

    const codes = valuesFor(POSTAL_KEY)
      .map(extractFiveDigitCode)
      .filter(Boolean);
    const officeNames = valuesFor(OFFICE_NAME_KEY)
      .map(cleanPlaceName)
      .filter(Boolean);
    const cities = valuesFor(OFFICE_CITY_KEY)
      .map(cleanPlaceName)
      .filter(Boolean);
    const addresses = valuesFor(OFFICE_ADDRESS_KEY)
      .filter(Boolean);
    const combined = valuesFor(COMBINED_OFFICE_KEY);

    if (combined.length) {
      for (const value of combined) {
        const code = extractFiveDigitCode(value);
        const name = cleanPlaceName(String(value).replace(/(?:^|\D)\d{5}(?:\D|$)/, ' '));
        if (code && name) {
          output.push({
            postalCode: code,
            postalOffice: name,
            city: cities[0] || name,
            ...(addresses[0] ? { address: addresses[0] } : {})
          });
        }
      }
    }

    if (codes.length && officeNames.length) {
      for (const postalCode of codes) {
        for (const postalOffice of officeNames) {
          output.push({
            postalCode,
            postalOffice,
            city: cities[0] || postalOffice,
            ...(addresses[0] ? { address: addresses[0] } : {})
          });
        }
      }
    }

    for (const [, value] of entries) {
      if (value && typeof value === 'object') visit(value);
    }
  };

  visit(parsed);

  const unique = new Map();
  for (const office of output) {
    if (!/^\d{5}$/.test(office.postalCode) || !office.postalOffice) continue;
    const key = `${office.postalCode}|${normalizeXmlKey(office.postalOffice)}`;
    if (!unique.has(key)) {
      unique.set(key, {
        ...office,
        postalOffice: office.postalOffice.normalize('NFC'),
        city: office.city.normalize('NFC')
      });
    }
  }

  return [...unique.values()].sort((a, b) => (
    a.postalCode.localeCompare(b.postalCode)
    || a.postalOffice.localeCompare(b.postalOffice, 'hr')
  ));
}
