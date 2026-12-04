/** Pomoćne funkcije za normalizaciju zapisa iz XML-a Hrvatske pošte. */
// Hrvatska pošta u službenom XML-u koristi `brojPu` za poštanski broj.
// Nazivi ključeva normaliziraju se u mala slova, pa je ovdje `brojpu`.
const POSTAL_KEY = /^(pbr|ptt|zip|postcode|postalcode|brojpu)$|postanskibroj|brojpostanskogureda|postanskiured/;
const PLACE_KEY = /naselje|naselja|nazivmjesta|mjestonaziv|^mjesto$|^grad$|^city$|locality|town|settlement|^place$/;

export function normalizeXmlKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function scalar(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (value && typeof value === 'object') {
    for (const key of ['#text', 'value', 'Value', 'naziv', 'Naziv']) {
      if (typeof value[key] === 'string' || typeof value[key] === 'number') return String(value[key]).trim();
    }
  }
  return '';
}

function extractFiveDigitCode(value) {
  const match = String(value ?? '').match(/(?:^|\D)(\d{5})(?:\D|$)/);
  return match?.[1] ?? '';
}

function cleanPlaceName(value) {
  return String(value ?? '')
    .replace(/\b\d{5}\b/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '')
    .trim();
}

/**
 * Rekurzivno pronalazi parove naselje–poštanski broj u parsiranom XML objektu.
 * Podržava promjene velikih/malih slova, dijakritike, XML atribute i varijante
 * naziva stupaca koje se u praksi pojavljuju u tabličnim izvozima.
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
      value: scalar(value)
    }));

    const codes = candidates
      .filter((entry) => POSTAL_KEY.test(entry.key))
      .map((entry) => extractFiveDigitCode(entry.value))
      .filter(Boolean);
    const places = candidates
      .filter((entry) => PLACE_KEY.test(entry.key))
      .map((entry) => cleanPlaceName(entry.value))
      .filter((name) => name && !/^\d+$/.test(name));

    if (codes.length && places.length) {
      const postalCode = codes[0];
      const city = places[0];
      if (city.length <= 80) output.push({ postalCode, city });
    }

    for (const [, value] of entries) {
      if (value && typeof value === 'object') visit(value);
    }
  };

  visit(parsed);

  const unique = new Map();
  for (const place of output) {
    const key = `${place.postalCode}|${place.city.normalize('NFC').toLocaleLowerCase('hr')}`;
    unique.set(key, { postalCode: place.postalCode, city: place.city.normalize('NFC') });
  }

  return [...unique.values()].sort((a, b) => (
    a.postalCode.localeCompare(b.postalCode) || a.city.localeCompare(b.city, 'hr')
  ));
}
