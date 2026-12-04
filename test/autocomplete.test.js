import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPostalCityOptions,
  buildPostalOfficeOptions,
  filterAutocompleteOptions,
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
  assert.deepEqual(mlini.map((item) => `${item.postalCode} — ${item.city}`), ['20207 — Mlini']);

  const zagreb = filterPostalPlaces(places, '10000', 'postalCode');
  assert.deepEqual(zagreb.map((item) => `${item.postalCode} — ${item.city}`), ['10000 — Zagreb']);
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
  assert.equal(matches[0].city, 'Zagreb');
});

test('stari zapisi bez naziva ureda ostaju kompatibilni', () => {
  const legacy = buildPostalOfficeOptions([
    { postalCode: '20207', city: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb' }
  ]);
  assert.deepEqual(legacy.map((item) => `${item.postalCode} — ${item.city}`), ['10000 — Zagreb', '20207 — Mlini']);
});

test('polje mjesta nudi i naziv poštanskog ureda ako nije zasebno evidentiran kao naselje', () => {
  const data = [
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' },
    { postalCode: '10000', city: 'Zagreb-Gornji Grad', postalOffice: 'Zagreb' }
  ];
  const cityOptions = buildPostalCityOptions(data);
  assert.ok(cityOptions.some((item) => item.city === 'Zagreb' && item.postalCode === '10000'));
  assert.ok(cityOptions.some((item) => item.city === 'Zagreb-Donji Grad' && item.postalCode === '10000'));
  const matches = filterPostalPlaces(data, 'Zagreb', 'city');
  assert.equal(matches[0].city, 'Zagreb');
  assert.equal(matches[0].postalCode, '10000');
});

 test('generičko filtriranje rangira potpuno podudaranje prije djelomičnog', () => {
  const values = ['Mlini Gornji', 'Mlini', 'Mlini Donji'];
  const filtered = filterAutocompleteOptions(values, 'Mlini', (value) => value, 8);
  assert.equal(filtered[0], 'Mlini');
});
