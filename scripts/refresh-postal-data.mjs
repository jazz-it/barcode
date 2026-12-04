#!/usr/bin/env node
/**
 * Ažurira dva odvojena službena šifrarnika Hrvatske pošte:
 * 1. sva naselja i pripadajuće odredišne poštanske urede;
 * 2. samostalni popis poštanskih ureda.
 *
 * Primarni XML „Naselje i odredišni poštanski ured” sadrži brojPu i nazivPu,
 * pa je sam dovoljan za puni autocomplete po poštanskom broju.
 * Zasebni XML „Poštanski ured” je dopunski i uvoz mu nije obvezan:
 * npm run postal:refresh -- ./mjestaRh.xml [./postanskiUredi.xml]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { extractPostalOffices, extractPostalPlaces, normalizeXmlKey } from './postal-data-parser.js';
import { buildPostalOfficeOptions } from '../src/lib/autocomplete.js';
import { normalizeSearch } from '../src/lib/validation.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const PLACES_OUTPUT = path.join(DATA_DIR, 'postal-places.json');
const OFFICES_OUTPUT = path.join(DATA_DIR, 'postal-offices.json');
const META_OUTPUT = path.join(DATA_DIR, 'data-meta.json');
const PLACES_URL = 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml';
const OFFICES_URL = 'https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml';
const MIN_PLACES = 1000;
const MIN_OFFICE_INDEX = 500;
const MIN_OFFICE_DIRECTORY = 500;

function parseArguments() {
  const positional = [];
  const named = {};
  for (let index = 2; index < process.argv.length; index += 1) {
    const arg = process.argv[index];
    if (arg === '--places' || arg === '--offices') {
      const value = process.argv[index + 1];
      if (!value) throw new Error(`Nedostaje putanja iza opcije ${arg}.`);
      named[arg.slice(2)] = value;
      index += 1;
    } else if (arg.startsWith('--')) {
      throw new Error(`Nepoznata opcija: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 2) throw new Error('Dopuštene su najviše dvije lokalne XML datoteke.');
  return {
    places: named.places || positional[0] || '',
    offices: named.offices || positional[1] || ''
  };
}

async function readOrFetch(inputPath, sourceUrl, label) {
  if (inputPath) {
    const resolvedPath = path.resolve(process.cwd(), inputPath);
    try {
      const xml = await fs.readFile(resolvedPath, 'utf8');
      console.log(`${label}: učitavam lokalnu datoteku ${resolvedPath}`);
      return xml;
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(
          `${label}: datoteka nije pronađena: ${resolvedPath}. ` +
          `Navedite ispravnu putanju ili izostavite argument za preuzimanje s ${sourceUrl}`
        );
      }
      throw error;
    }
  }

  console.log(`${label}: preuzimam ${sourceUrl}`);
  const response = await fetch(sourceUrl, {
    headers: { 'User-Agent': 'HUB3A-PDF417-generator/2.4' },
    signal: AbortSignal.timeout(45_000)
  });
  if (!response.ok) throw new Error(`${label}: preuzimanje nije uspjelo (HTTP ${response.status}).`);
  const xml = await response.text();
  if (!xml.trim().startsWith('<')) throw new Error(`${label}: odgovor nije XML dokument.`);
  return xml;
}

async function readOptionalOrFetch(inputPath, sourceUrl, label) {
  try {
    return await readOrFetch(inputPath, sourceUrl, label);
  } catch (error) {
    console.warn(`${label}: dopunski izvor nije dostupan; nastavljam bez njega. ${error.message}`);
    return '';
  }
}

function parseXml(xml, label) {
  if (!xml.trim().startsWith('<')) throw new Error(`${label}: ulaz nije XML dokument.`);
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    trimValues: true,
    textNodeName: '#text'
  }).parse(xml);
}

function listKeys(parsed) {
  const keys = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    Object.keys(node).forEach((key) => keys.add(key));
    Object.values(node).forEach((value) => { if (value && typeof value === 'object') visit(value); });
  };
  visit(parsed);
  return [...keys].slice(0, 80).join(', ');
}

async function writeTemporary(filePath, value) {
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return tempPath;
}

try {
  const inputs = parseArguments();
  // Prvi XML je obvezan jer sadrži eksplicitnu vezu naselje -> odredišni ured.
  const placesXml = await readOrFetch(inputs.places, PLACES_URL, 'Naselja i odredišni uredi');
  const placesParsed = parseXml(placesXml, 'XML naselja i odredišnih ureda');
  const places = extractPostalPlaces(placesParsed);
  const placeCodes = new Set(places.map((place) => place.postalCode));
  const placeCodesWithOfficeName = new Set(
    places.filter((place) => place.postalOffice).map((place) => place.postalCode)
  );

  if (places.length < MIN_PLACES || placeCodes.size < 100) {
    throw new Error(
      `XML naselja: pronađeno ${places.length} parova i ${placeCodes.size} poštanskih brojeva; ` +
      `očekuje se najmanje ${MIN_PLACES} parova. Prepoznati XML ključevi: ${listKeys(placesParsed)}`
    );
  }

  // Zasebni imenik stvarnih poštanskih ureda je samo dopunski. Ako njegov XML
  // ne radi ili mu se struktura promijeni, primarni XML i dalje može izgraditi
  // ispravan indeks zahvaljujući poljima brojPu/nazivPu.
  const existingOffices = JSON.parse(await fs.readFile(OFFICES_OUTPUT, 'utf8'));
  let offices = existingOffices;
  let importedOfficeDirectory = false;
  const officesXml = await readOptionalOrFetch(inputs.offices, OFFICES_URL, 'Dopunski imenik poštanskih ureda');

  if (officesXml) {
    try {
      const officesParsed = parseXml(officesXml, 'XML poštanskih ureda');
      const parsedOffices = extractPostalOffices(officesParsed);
      const parsedOfficeCodes = new Set(parsedOffices.map((office) => office.postalCode));
      if (parsedOffices.length >= MIN_OFFICE_DIRECTORY && parsedOfficeCodes.size >= MIN_OFFICE_DIRECTORY) {
        offices = parsedOffices;
        importedOfficeDirectory = true;
        console.log(`Dopunski imenik: ${offices.length} ureda, ${parsedOfficeCodes.size} brojeva.`);
      } else {
        console.warn(
          `Dopunski XML nije dao dovoljno zapisa (${parsedOffices.length} ureda / ` +
          `${parsedOfficeCodes.size} brojeva); zadržavam postojeći dopunski imenik.`
        );
        console.warn(`Prepoznati XML ključevi: ${listKeys(officesParsed)}`);
      }
    } catch (error) {
      console.warn(`Dopunski XML nije moguće iskoristiti; zadržavam postojeći imenik. ${error.message}`);
    }
  }

  const officeIndex = buildPostalOfficeOptions(places, offices);
  const requiredOfficeReferences = [
    { postalCode: '10000', postalOffice: 'Zagreb' },
    { postalCode: '48306', postalOffice: 'Sokolovac' }
  ];
  const missingOfficeReferences = requiredOfficeReferences.filter((expected) => !officeIndex.some((office) => (
    office.postalCode === expected.postalCode
    && normalizeSearch(office.postalOffice) === normalizeSearch(expected.postalOffice)
  )));

  if (officeIndex.length < MIN_OFFICE_INDEX || missingOfficeReferences.length) {
    throw new Error(
      `Primarni XML dao je ${placeCodesWithOfficeName.size} različitih poštanskih brojeva ` +
      `s izričitim nazivom odredišnog ureda, a kombinirani autocomplete indeks sadrži ` +
      `${officeIndex.length} ureda. Očekuje se najmanje ${MIN_OFFICE_INDEX}. ` +
      (missingOfficeReferences.length ? `Nedostaju kontrolni uredi: ${missingOfficeReferences.map((item) => `${item.postalCode} — ${item.postalOffice}`).join(', ')}. ` : '') +
      `Prepoznati XML ključevi: ${listKeys(placesParsed)}. ` +
      'Datoteke nisu zamijenjene.'
    );
  }

  const meta = JSON.parse(await fs.readFile(META_OUTPUT, 'utf8'));
  const importedAt = new Date().toISOString().slice(0, 10);
  const nextMeta = {
    ...meta,
    postalPlaces: {
      status: 'full',
      importedAt,
      records: places.length,
      postalCodes: placeCodes.size,
      destinationOffices: placeCodesWithOfficeName.size,
      source: 'Hrvatska pošta – Naselje i odredišni poštanski ured',
      sourceUrl: PLACES_URL,
      note: 'Primarni izvor; svaki zapis povezuje naselje s pripadajućim odredišnim uredom putem brojPu/nazivPu.'
    }
  };

  if (importedOfficeDirectory) {
    const officeCodes = new Set(offices.map((office) => office.postalCode));
    nextMeta.postalOffices = {
      status: 'full',
      importedAt,
      records: offices.length,
      postalCodes: officeCodes.size,
      source: 'Hrvatska pošta – Poštanski ured',
      sourceUrl: OFFICES_URL,
      note: 'Dopunski imenik fizičkih poštanskih ureda.'
    };
  } else {
    nextMeta.postalOffices = {
      ...(meta.postalOffices ?? {}),
      note: 'Dopunski imenik nije osvježen; primarni autocomplete indeks izveden je iz polja brojPu/nazivPu.'
    };
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFiles = await Promise.all([
    writeTemporary(PLACES_OUTPUT, places),
    writeTemporary(OFFICES_OUTPUT, offices),
    writeTemporary(META_OUTPUT, nextMeta)
  ]);

  // Datoteke se zamjenjuju tek nakon što je primarni XML provjeren i stvarni
  // indeks sadrži dovoljan broj jedinstvenih poštanskih ureda.
  await fs.rename(tempFiles[0], PLACES_OUTPUT);
  await fs.rename(tempFiles[1], OFFICES_OUTPUT);
  await fs.rename(tempFiles[2], META_OUTPUT);

  console.log(`Naselja: ${places.length} zapisa, ${placeCodes.size} poštanskih brojeva.`);
  console.log(`Naselja s izričitim nazivom odredišnog ureda: ${placeCodesWithOfficeName.size} brojeva.`);
  console.log(`Autocomplete indeks: ${officeIndex.length} različitih odredišnih ureda.`);
  console.log(importedOfficeDirectory
    ? 'Primarni i dopunski šifrarnik uspješno su ažurirani.'
    : 'Primarni šifrarnik uspješno je ažuriran; postojeći dopunski imenik je zadržan.');
  console.log('Sljedeći korak: npm run pages:sync, zatim npm test i npm run build.');
} catch (error) {
  console.error(`Ažuriranje nije uspjelo: ${error.message}`);
  process.exitCode = 1;
}
