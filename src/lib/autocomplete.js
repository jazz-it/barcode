import { normalizeSearch } from './validation.js';

/**
 * Filtrira lokalni šifrarnik. Točno podudaranje ima prednost pred početnim,
 * a početno podudaranje pred onim koje se pojavljuje samo unutar naziva.
 * `getExactMatchText` omogućuje da se, primjerice, točan naziv naselja
 * rangira ispred drugih naselja čiji naziv samo počinje istim tekstom.
 */
export function filterAutocompleteOptions(
  options,
  query,
  getSearchText,
  limit = 8,
  getExactMatchText = getSearchText
) {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return options.slice(0, limit);

  return options
    .map((option, index) => {
      const normalized = normalizeSearch(getSearchText(option));
      const exact = normalizeSearch(getExactMatchText(option));
      return { option, index, normalized, exact };
    })
    .filter(({ normalized }) => normalized.includes(normalizedQuery))
    .sort((a, b) => {
      const aExact = a.exact === normalizedQuery ? 0 : 1;
      const bExact = b.exact === normalizedQuery ? 0 : 1;
      const aStarts = a.normalized.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = b.normalized.startsWith(normalizedQuery) ? 0 : 1;
      return aExact - bExact
        || aStarts - bStarts
        || a.normalized.localeCompare(b.normalized, 'hr')
        || a.index - b.index;
    })
    .slice(0, limit)
    .map(({ option }) => option);
}

/**
 * Iz službenih zapisa gradi točno jedan prijedlog za svaki poštanski broj.
 * Hrvatska pošta u XML-u navodi više naselja za isti odredišni ured. Ta
 * naselja ne smiju zauzeti sva mjesta padajućeg popisa poštanskog broja.
 *
 * Naziv ureda (`postalOffice`) bira se prema najčešćem nazivu u zapisima za
 * taj broj. U starijem početnom skupu, koji nema `postalOffice`, koristi se
 * naziv naselja kao kompatibilna zamjena.
 */
export function buildPostalOfficeOptions(places = []) {
  const groups = new Map();

  for (const place of places) {
    const postalCode = String(place.postalCode ?? '').trim();
    const officeName = String(place.postalOffice || place.city || '').trim();
    if (!/^\d{5}$/.test(postalCode) || !officeName) continue;

    if (!groups.has(postalCode)) groups.set(postalCode, new Map());
    const names = groups.get(postalCode);
    const key = normalizeSearch(officeName);
    const current = names.get(key) ?? { name: officeName, count: 0 };
    current.count += 1;
    names.set(key, current);
  }

  return [...groups.entries()]
    .map(([postalCode, names]) => {
      const [canonical] = [...names.values()].sort((a, b) => (
        b.count - a.count
        || a.name.length - b.name.length
        || a.name.localeCompare(b.name, 'hr')
      ));
      return {
        postalCode,
        city: canonical.name,
        postalOffice: canonical.name
      };
    })
    .sort((a, b) => a.postalCode.localeCompare(b.postalCode));
}

/**
 * Popis za polje mjesta sadrži stvarna naselja (`naselje`) i nazive
 * odredišnih poštanskih ureda (`nazivPu`). Ured je uključen radi praktičnih
 * unosa poput „Zagreb — 10000”, čak i kada nije zaseban zapis naselja.
 */
export function buildPostalCityOptions(places = []) {
  const cities = new Map();
  const add = (place) => {
    const postalCode = String(place.postalCode ?? '').trim();
    const city = String(place.city ?? '').trim();
    if (!/^\d{5}$/.test(postalCode) || !city) return;
    const key = `${postalCode}|${normalizeSearch(city)}`;
    if (!cities.has(key)) {
      cities.set(key, {
        postalCode,
        city,
        postalOffice: String(place.postalOffice || city).trim()
      });
    }
  };

  places.forEach(add);
  buildPostalOfficeOptions(places).forEach(add);

  return [...cities.values()].sort((a, b) => (
    a.city.localeCompare(b.city, 'hr') || a.postalCode.localeCompare(b.postalCode)
  ));
}

export function filterPostalPlaces(places, query, field = 'city', limit = 8) {
  if (field === 'postalCode') {
    return filterAutocompleteOptions(
      buildPostalOfficeOptions(places),
      query,
      (place) => place.postalCode,
      limit,
      (place) => place.postalCode
    );
  }

  return filterAutocompleteOptions(
    buildPostalCityOptions(places),
    query,
    (place) => `${place.city} ${place.postalCode}`,
    limit,
    (place) => place.city
  );
}
