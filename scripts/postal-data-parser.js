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
            postalOffice: postalOffices[0] || city,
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
        postalOffice: place.postalOffice.normalize('NFC'),
        ...(place.county ? { county: place.county.normalize('NFC') } : {})
      });
    }
  }

  return [...unique.values()].sort((a, b) => (
    a.postalCode.localeCompare(b.postalCode) || a.city.localeCompare(b.city, 'hr')
  ));
}
