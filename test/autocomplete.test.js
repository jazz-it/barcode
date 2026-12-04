import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPostalCityOptions,
  buildPostalOfficeOptions,
  filterAutocompleteOptions,
  filterPostalOfficeOptions,
  filterPostalPlaces
} from '../src/lib/autocomplete.js';

const places = [
  { postalCode: '20207', city: 'Bosanka', postalOffice: 'Mlini' },
  { postalCode: '20207', city: 'Brašina', postalOffice: 'Mlini' },
  { postalCode: '20207', city: 'Mlini', postalOffice: 'Mlini' },
  { postalCode: '20207', city: 'Plat', postalOffice: 'Mlini' },
  { postalCode: '20207', city: 'Srebreno', postalOffice: 'Mlini' },
  { postalCode: '20207', city: 'Zavrelje', postalOffice: 'Mlini' },
  { postalCode: '20210', city: 'Cavtat', postalOffice: 'Cavtat' },
  { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' },
  { postalCode: '10000', city: 'Zagreb-Gornji Grad', postalOffice: 'Zagreb' }
];

test('poštanski broj prikazuje jedan odredišni ured, a ne sva pripadajuća naselja', () => {
  const options = buildPostalOfficeOptions(places);
  assert.equal(options.length, 3, 'svaki poštanski broj smije se pojaviti samo jednom');

  const mlini = filterPostalPlaces(places, '20207', 'postalCode');
  assert.deepEqual(mlini.map((item) => `${item.postalCode} — ${item.postalOffice}`), ['20207 — Mlini']);

  const zagreb = filterPostalPlaces(places, '10000', 'postalCode');
  assert.deepEqual(zagreb.map((item) => `${item.postalCode} — ${item.postalOffice}`), ['10000 — Zagreb']);
});

test('pretraga po nazivu naselja prikazuje točno naselje i pripadajući broj na prvom mjestu', () => {
  const byName = filterPostalPlaces(places, 'Mlini', 'city');
  assert.equal(byName[0].city, 'Mlini');
  assert.equal(byName[0].postalCode, '20207');
});

test('točno podudaranje naselja ima prednost pred dužim nazivima koji počinju istom riječi', () => {
  const data = [
    { postalCode: '20207', city: 'Mlini Gornji', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Mlini Donji', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Mlini', postalOffice: 'Mlini' }
  ];
  const matches = filterPostalPlaces(data, 'Mlini', 'city');
  assert.equal(matches[0].city, 'Mlini');
  assert.equal(matches[0].postalCode, '20207');
});

test('svaki poštanski broj ostaje jedan prijedlog i ako ulazni XML ima više varijanti naziva ureda', () => {
  const data = [
    { postalCode: '10000', city: 'A', postalOffice: 'Zagreb' },
    { postalCode: '10000', city: 'B', postalOffice: 'Zagreb' },
    { postalCode: '10000', city: 'C', postalOffice: 'Zagreb centar' },
    { postalCode: '20207', city: 'Mlini', postalOffice: 'Mlini' }
  ];
  const matches = filterPostalPlaces(data, '10000', 'postalCode');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].postalOffice, 'Zagreb');
});

test('stari zapisi bez naziva ureda ostaju kompatibilni', () => {
  const legacy = buildPostalOfficeOptions([
    { postalCode: '20207', city: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb' }
  ]);
  assert.deepEqual(legacy.map((item) => `${item.postalCode} — ${item.city}`), ['10000 — Zagreb', '20207 — Mlini']);
});

test('polje mjesta prikazuje naselja, a ne nazive poštanskih ureda koji nisu naselja', () => {
  const data = [
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' },
    { postalCode: '10000', city: 'Zagreb-Gornji Grad', postalOffice: 'Zagreb' }
  ];
  const cityOptions = buildPostalCityOptions(data);
  assert.ok(cityOptions.some((item) => item.city === 'Zagreb-Donji Grad' && item.postalCode === '10000'));
  assert.ok(cityOptions.some((item) => item.city === 'Zagreb-Gornji Grad' && item.postalCode === '10000'));
  assert.equal(cityOptions.some((item) => item.city === 'Zagreb' && item.postalCode === '10000'), false);
});

 test('generičko filtriranje rangira potpuno podudaranje prije djelomičnog', () => {
  const values = ['Mlini Gornji', 'Mlini', 'Mlini Donji'];
  const filtered = filterAutocompleteOptions(values, 'Mlini', (value) => value, 8);
  assert.equal(filtered[0], 'Mlini');
});


test('zasebni šifrarnik poštanskih ureda ima prednost pred naseljima', () => {
  const settlements = [
    { postalCode: '10000', city: 'Zagreb-Donji Grad' },
    { postalCode: '10000', city: 'Zagreb-Gornji Grad' },
    { postalCode: '20207', city: 'Plat' },
    { postalCode: '20207', city: 'Srebreno' }
  ];
  const offices = [
    { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' },
    { postalCode: '20207', postalOffice: 'Mlini', city: 'Mlini' }
  ];
  const options = buildPostalOfficeOptions(settlements, offices);
  assert.deepEqual(options.map((office) => `${office.postalCode} — ${office.postalOffice}`), [
    '10000 — Zagreb',
    '20207 — Mlini'
  ]);
  assert.equal(filterPostalOfficeOptions(options, '10000')[0].postalOffice, 'Zagreb');
  assert.equal(filterPostalOfficeOptions(options, '20207')[0].postalOffice, 'Mlini');
  assert.equal(filterPostalOfficeOptions(options, '2027')[0].postalCode, '20207');
});

test('polje mjesta zadržava stvarna naselja, a može ponuditi i sjedište ureda', () => {
  const settlements = [
    { postalCode: '20207', city: 'Plat', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Srebreno', postalOffice: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' }
  ];
  const offices = [
    { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' },
    { postalCode: '20207', postalOffice: 'Mlini', city: 'Mlini' }
  ];
  const cities = buildPostalCityOptions(settlements, offices);
  assert.ok(cities.some((item) => item.city === 'Zagreb' && item.postalCode === '10000'));
  assert.ok(cities.some((item) => item.city === 'Zagreb-Donji Grad' && item.postalCode === '10000'));
  assert.ok(cities.some((item) => item.city === 'Mlini' && item.postalCode === '20207'));
});


test('djelomični popis poštanskih ureda ne skriva urede izvedive iz potpunog šifrarnika naselja', () => {
  const fullSettlementMap = [
    { postalCode: '20207', city: 'Mlini', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Plat', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Srebreno', postalOffice: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' },
    { postalCode: '10000', city: 'Zagreb-Gornji Grad', postalOffice: 'Zagreb' },
    { postalCode: '42220', city: 'Novi Marof', postalOffice: 'Novi Marof' }
  ];
  // Simulira aktualno stanje u kojem zasebni popis poštanskih ureda sadrži
  // samo početnih 60 stavki, ali je potpuni šifrarnik naselja već uvezen.
  const partialOfficeDirectory = [
    // Ovaj ured nije nužno prisutan u skupu naselja; popis je namjerno samo dopunski.
    { postalCode: '10010', postalOffice: 'Zagreb-Sloboština', city: 'Zagreb' }
  ];

  const options = buildPostalOfficeOptions(fullSettlementMap, partialOfficeDirectory);
  assert.deepEqual(options.map((office) => `${office.postalCode} — ${office.postalOffice}`), [
    '10000 — Zagreb',
    '10010 — Zagreb-Sloboština',
    '20207 — Mlini',
    '42220 — Novi Marof'
  ]);
  assert.equal(filterPostalOfficeOptions(options, '2027')[0].postalCode, '20207');
  assert.equal(filterPostalOfficeOptions(options, '20207')[0].postalOffice, 'Mlini');
  assert.equal(filterPostalOfficeOptions(options, '10000')[0].postalOffice, 'Zagreb');
});

test('točno podudaranje broja ima prednost pred djelomičnim i približnim rezultatima', () => {
  const options = [
    { postalCode: '12027', postalOffice: 'Primjer A', city: 'Primjer A' },
    { postalCode: '20207', postalOffice: 'Mlini', city: 'Mlini' },
    { postalCode: '20270', postalOffice: 'Primjer B', city: 'Primjer B' },
    { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' }
  ];
  const shortQueryMatches = filterPostalOfficeOptions(options, '2027');
  assert.equal(shortQueryMatches[0].postalCode, '20207', 'jedan izostavljeni znak 0 treba rangirati prije običnog prefiksa');
  assert.ok(shortQueryMatches.some((office) => office.postalCode === '20270'), 'obično prefiksno podudaranje i dalje mora ostati dostupno');
  assert.equal(filterPostalOfficeOptions(options, '20207')[0].postalCode, '20207');
  assert.equal(filterPostalOfficeOptions(options, '10000')[0].postalCode, '10000');
});
