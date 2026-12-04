#!/usr/bin/env node
/**
 * Provjerava koliko stvarnih poštanskih ureda autocomplete može ponuditi.
 * Sama veličina šifrarnika naselja nije dovoljna: stariji zapisi mogu imati
 * samo `postalCode` + `city`, bez službenog naziva ureda (`postalOffice`).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPostalOfficeOptions } from '../src/lib/autocomplete.js';
import { normalizeSearch } from '../src/lib/validation.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.POSTAL_DATA_DIR ? path.resolve(process.env.POSTAL_DATA_DIR) : path.join(ROOT, 'src/data');
const places = JSON.parse(await fs.readFile(path.join(DATA, 'postal-places.json'), 'utf8'));
const offices = JSON.parse(await fs.readFile(path.join(DATA, 'postal-offices.json'), 'utf8'));
const meta = JSON.parse(await fs.readFile(path.join(DATA, 'data-meta.json'), 'utf8'));
const officeOptions = buildPostalOfficeOptions(places, offices);
const uniquePlaceCodes = new Set(places.map((item) => String(item.postalCode ?? '').trim()).filter((code) => /^\d{5}$/.test(code)));
const placeCodesWithOfficeName = new Set(
  places
    .filter((item) => String(item.postalOffice ?? item.nazivPu ?? '').trim())
    .map((item) => String(item.postalCode ?? item.brojPu ?? '').trim())
    .filter((code) => /^\d{5}$/.test(code))
);
const uniqueDirectoryCodes = new Set(
  offices
    .map((item) => String(item.postalCode ?? item.brojPu ?? '').trim())
    .filter((code) => /^\d{5}$/.test(code))
);

const requiredOffices = [
  { postalCode: '10000', postalOffice: 'Zagreb' },
  { postalCode: '48306', postalOffice: 'Sokolovac' }
];
const missingRequiredOffices = requiredOffices.filter((expected) => !officeOptions.some((office) => (
  office.postalCode === expected.postalCode
  && normalizeSearch(office.postalOffice) === normalizeSearch(expected.postalOffice)
)));

const stats = {
  officeOptions: officeOptions.length,
  requiredReferenceOfficesPresent: requiredOffices.length - missingRequiredOffices.length,
  missingRequiredOffices: missingRequiredOffices.map((office) => `${office.postalCode} — ${office.postalOffice}`),
  settlementRecords: places.length,
  settlementPostalCodes: uniquePlaceCodes.size,
  settlementCodesWithExplicitOfficeName: placeCodesWithOfficeName.size,
  directoryRecords: offices.length,
  directoryPostalCodes: uniqueDirectoryCodes.size,
  settlementsStatus: meta.postalPlaces?.status ?? 'unknown',
  officesStatus: meta.postalOffices?.status ?? 'unknown'
};

if (process.argv.includes('--count-only')) {
  console.log(stats.officeOptions);
} else {
  console.log('Provjera lokalnog indeksa poštanskih ureda:');
  console.table(stats);
  const failures = [];
  if (stats.officeOptions < 500) {
    failures.push(`indeks sadrži samo ${stats.officeOptions} različitih ureda; očekuje se najmanje 500`);
  }
  if (missingRequiredOffices.length) {
    failures.push(`nedostaju kontrolni zapisi: ${stats.missingRequiredOffices.join(', ')}`);
  }
  if (failures.length) {
    console.error(`Indeks nije spreman za objavu: ${failures.join('; ')}. Pokrenite npm run postal:refresh.`);
    process.exitCode = 1;
  } else {
    console.log('Indeks poštanskih ureda zadovoljava kontrolu objave, uključujući 10000 — Zagreb i 48306 — Sokolovac.');
  }
}
