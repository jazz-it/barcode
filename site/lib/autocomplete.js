import { normalizeSearch } from './validation.js';

/**
 * Filtrira lokalni šifrarnik. Točno podudaranje ima prednost pred početnim,
 * a početno podudaranje pred onim koje se pojavljuje samo unutar naziva.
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

function officeFields(record) {
  const postalCode = String(record?.postalCode ?? record?.code ?? '').trim();
  // Naziv poštanskog ureda mora doći iz izričitog polja `postalOffice` /
  // `nazivPu`. Nikada ga ne izvodimo iz naziva naselja (`city`): naselje poput
  // Grdaka može imati broj 48306, ali odredišni ured za taj broj je Sokolovac.
  const postalOffice = String(
    record?.postalOffice ?? record?.officeName ?? record?.office ?? record?.name ?? ''
  ).trim();
  const city = String(record?.city ?? record?.locality ?? record?.place ?? '').trim();
  return { postalCode, postalOffice, city };
}

function addOfficeCandidate(groups, record) {
  const normalized = officeFields(record);
  if (!/^\d{5}$/.test(normalized.postalCode) || !normalized.postalOffice) return;

  if (!groups.has(normalized.postalCode)) groups.set(normalized.postalCode, new Map());
  const names = groups.get(normalized.postalCode);
  const key = normalizeSearch(normalized.postalOffice);
  const current = names.get(key) ?? {
    postalOffice: normalized.postalOffice,
    count: 0,
    // Sjedište poštanskog ureda potvrđeno je i u polju fizičke lokacije.
    locationMatchesOffice: false
  };
  current.count += 1;
  current.locationMatchesOffice ||= Boolean(
    normalized.city && normalizeSearch(normalized.city) === normalizeSearch(normalized.postalOffice)
  );
  names.set(key, current);
}

/**
 * Izgrađuje popis odredišnih poštanskih ureda.
 *
 * Primarni izvor je skup „Naselje i odredišni poštanski ured”: `brojPu` i
 * `nazivPu` izričito povezuju svako naselje s njegovim odredišnim uredom.
 * Iz tog skupa naziv se određuje većinskim glasom za isti poštanski broj.
 *
 * Zasebni popis „Poštanski ured” služi samo kao dopuna za brojeve koji u skupu
 * naselja nedostaju. Ne smije nadjačati izričito mapiranje `nazivPu` jer bi
 * pogrešno parsiran naziv naselja mogao zamijeniti naziv poštanskog ureda.
 * Primjer: Grdak je naselje koje pripada uredu 48306 Sokolovac; nije naziv
 * poštanskog ureda.
 */
export function buildPostalOfficeOptions(places = [], officialOffices = []) {
  const groups = new Map();

  for (const record of places) addOfficeCandidate(groups, record);

  // Dopunski direktorij koristi se samo za kodove bez izričitog mapiranja
  // u skupu naselja. Ako isti broj postoji u oba skupa, `nazivPu` ima prednost.
  for (const record of officialOffices) {
    const normalized = officeFields(record);
    if (!/^\d{5}$/.test(normalized.postalCode) || !normalized.postalOffice) continue;
    if (groups.has(normalized.postalCode) && groups.get(normalized.postalCode).size > 0) continue;
    addOfficeCandidate(groups, record);
  }

  return [...groups.entries()]
    .map(([postalCode, names]) => {
      const [canonical] = [...names.values()].sort((a, b) => (
        b.count - a.count
        || Number(b.locationMatchesOffice) - Number(a.locationMatchesOffice)
        || a.postalOffice.localeCompare(b.postalOffice, 'hr')
      ));
      return {
        postalCode,
        // Kod odabira poštanskog broja polje mjesta dobiva naziv odredišnog ureda,
        // a ne proizvoljno naselje koje taj ured opslužuje.
        city: canonical.postalOffice,
        postalOffice: canonical.postalOffice
      };
    })
    .sort((a, b) => a.postalCode.localeCompare(b.postalCode));
}

/**
 * Za polje mjesta koristi stvarna naselja iz skupa „Naselje i odredišni
 * poštanski ured”. Lokalitet iz službenog popisa poštanskih ureda dodaje se
 * samo ako već nije prisutan za isti par mjesta i poštanskog broja.
 */
export function buildPostalCityOptions(places = [], officialOffices = []) {
  const cities = new Map();
  const add = (record) => {
    const postalCode = String(record?.postalCode ?? '').trim();
    const city = String(record?.city ?? record?.locality ?? record?.place ?? '').trim();
    if (!/^\d{5}$/.test(postalCode) || !city) return;

    const key = `${postalCode}|${normalizeSearch(city)}`;
    if (!cities.has(key)) {
      cities.set(key, {
        postalCode,
        city,
        postalOffice: String(record.postalOffice ?? record.name ?? city).trim()
      });
    }
  };

  places.forEach(add);
  officialOffices.forEach(add);

  return [...cities.values()].sort((a, b) => (
    a.city.localeCompare(b.city, 'hr') || a.postalCode.localeCompare(b.postalCode)
  ));
}

/**
 * Traži po broju poštanskog ureda. Osim uobičajenog podudaranja podržava i
 * jedan slučajno izostavljen znak 0 (npr. upit 2027 pronađe 20207).
 * Točno podudaranje ima prednost, a vjerojatno izostavljena nula rangira se
 * ispred običnih prefiksnih rezultata kako bi se tipfeler lakše uočio.
 */
export function filterPostalOfficeOptions(options, query, limit = 8) {
  const normalizedQuery = normalizeSearch(query).replace(/\s+/g, '');
  if (!normalizedQuery) return options.slice(0, limit);

  const ranked = options
    .map((office, index) => {
      const code = String(office.postalCode ?? '');
      let rank = 4;
      if (code === normalizedQuery) rank = 0;
      else if (/^\d{3,5}$/.test(normalizedQuery)
        && code.length === normalizedQuery.length + 1
        && [...code].some((digit, position) => (
          digit === '0' && code.slice(0, position) + code.slice(position + 1) === normalizedQuery
        ))) rank = 1;
      else if (code.startsWith(normalizedQuery)) rank = 2;
      else if (code.includes(normalizedQuery)) rank = 3;
      return { office, index, rank, code };
    })
    .filter((entry) => entry.rank < 4)
    .sort((a, b) => (
      a.rank - b.rank
      || a.code.localeCompare(b.code)
      || a.index - b.index
    ));

  return ranked.slice(0, limit).map(({ office }) => office);
}

export function filterPostalPlaces(places, query, field = 'city', limit = 8, officialOffices = []) {
  if (field === 'postalCode') {
    return filterPostalOfficeOptions(buildPostalOfficeOptions(places, officialOffices), query, limit);
  }

  return filterAutocompleteOptions(
    buildPostalCityOptions(places, officialOffices),
    query,
    (place) => `${place.city} ${place.postalCode}`,
    limit,
    (place) => place.city
  );
}
