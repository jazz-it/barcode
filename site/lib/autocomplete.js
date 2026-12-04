import { normalizeSearch } from './validation.js';

/**
 * Filtrira lokalni šifrarnik bez mrežnih poziva. Rezultati koji počinju
 * upisanim pojmom imaju prednost pred rezultatima koji ga samo sadržavaju.
 */
export function filterAutocompleteOptions(options, query, getSearchText, limit = 8) {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return options.slice(0, limit);

  return options
    .map((option, index) => ({
      option,
      index,
      normalized: normalizeSearch(getSearchText(option))
    }))
    .filter(({ normalized }) => normalized.includes(normalizedQuery))
    .sort((a, b) => {
      const aStarts = a.normalized.startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = b.normalized.startsWith(normalizedQuery) ? 0 : 1;
      return aStarts - bStarts || a.normalized.localeCompare(b.normalized, 'hr') || a.index - b.index;
    })
    .slice(0, limit)
    .map(({ option }) => option);
}

export function filterPostalPlaces(places, query, field = 'city', limit = 8) {
  const getter = field === 'postalCode'
    ? (place) => `${place.postalCode} ${place.city}`
    : (place) => `${place.city} ${place.postalCode}`;
  return filterAutocompleteOptions(places, query, getter, limit);
}
