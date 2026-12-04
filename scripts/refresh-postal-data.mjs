#!/usr/bin/env node
/**
 * Ažurira dva odvojena službena šifrarnika Hrvatske pošte:
 * 1. sva naselja i pripadajuće odredišne poštanske urede;
 * 2. samostalni popis poštanskih ureda.
 *
 * Bez argumenata preuzima oba XML-a. Za rad bez izravnog pristupa internetu
 * moguće je navesti obje lokalne datoteke:
 * npm run postal:refresh -- ./mjestaRh.xml ./postanskiUredi.xml
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { extractPostalOffices, extractPostalPlaces, normalizeXmlKey } from './postal-data-parser.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src/data');
const PLACES_OUTPUT = path.join(DATA_DIR, 'postal-places.json');
const OFFICES_OUTPUT = path.join(DATA_DIR, 'postal-offices.json');
const META_OUTPUT = path.join(DATA_DIR, 'data-meta.json');
const PLACES_URL = 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml';
const OFFICES_URL = 'https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml';
const MIN_PLACES = 1000;
const MIN_OFFICES = 500;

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
  const [placesXml, officesXml] = await Promise.all([
    readOrFetch(inputs.places, PLACES_URL, 'Naselja'),
    readOrFetch(inputs.offices, OFFICES_URL, 'Poštanski uredi')
  ]);

  const placesParsed = parseXml(placesXml, 'XML naselja');
  const officesParsed = parseXml(officesXml, 'XML poštanskih ureda');
  const places = extractPostalPlaces(placesParsed);
  const offices = extractPostalOffices(officesParsed);
  const placeCodes = new Set(places.map((place) => place.postalCode));
  const officeCodes = new Set(offices.map((office) => office.postalCode));

  if (places.length < MIN_PLACES || placeCodes.size < 100) {
    throw new Error(
      `XML naselja: pronađeno ${places.length} parova i ${placeCodes.size} poštanskih brojeva; ` +
      `očekuje se najmanje ${MIN_PLACES} parova. Prepoznati XML ključevi: ${listKeys(placesParsed)}`
    );
  }
  if (offices.length < MIN_OFFICES || officeCodes.size < MIN_OFFICES) {
    throw new Error(
      `XML poštanskih ureda: pronađeno ${offices.length} ureda i ${officeCodes.size} različitih brojeva; ` +
      `očekuje se najmanje ${MIN_OFFICES}. Prepoznati XML ključevi: ${listKeys(officesParsed)}`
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
      source: 'Hrvatska pošta – Naselje i odredišni poštanski ured',
      sourceUrl: PLACES_URL,
      note: 'Svaki zapis povezuje naselje s pripadajućim odredišnim poštanskim uredom.'
    },
    postalOffices: {
      status: 'full',
      importedAt,
      records: offices.length,
      postalCodes: officeCodes.size,
      source: 'Hrvatska pošta – Poštanski ured',
      sourceUrl: OFFICES_URL,
      note: 'Samostalni službeni popis poštanskih ureda koristi se za autocomplete po poštanskom broju.'
    }
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFiles = await Promise.all([
    writeTemporary(PLACES_OUTPUT, places),
    writeTemporary(OFFICES_OUTPUT, offices),
    writeTemporary(META_OUTPUT, nextMeta)
  ]);

  // Datoteke se zamjenjuju tek nakon što su oba XML-a uspješno parsirana i provjerena.
  await fs.rename(tempFiles[0], PLACES_OUTPUT);
  await fs.rename(tempFiles[1], OFFICES_OUTPUT);
  await fs.rename(tempFiles[2], META_OUTPUT);

  console.log(`Naselja: ${places.length} zapisa, ${placeCodes.size} poštanskih brojeva.`);
  console.log(`Poštanski uredi: ${offices.length} zapisa, ${officeCodes.size} poštanskih brojeva.`);
  console.log('Oba lokalna šifrarnika uspješno su ažurirana.');
  console.log('Sljedeći korak: npm run pages:sync, zatim npm test i npm run build.');
} catch (error) {
  console.error(`Ažuriranje nije uspjelo: ${error.message}`);
  process.exitCode = 1;
}
