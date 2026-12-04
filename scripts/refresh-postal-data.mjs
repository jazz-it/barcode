#!/usr/bin/env node
/**
 * Ažurira lokalni šifrarnik svih naselja i odredišnih poštanskih ureda.
 * Bez argumenta preuzima javni XML Hrvatske pošte. Moguće je predati i već
 * preuzetu datoteku: npm run postal:refresh -- ./mjestaRh.xml
 *
 * Skripta namjerno odbija premalen ili neprepoznat skup kako slučajno ne bi
 * zamijenila postojeću potpuniju bazu nepotpunim ili pogrešno protumačenim izvozom.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { extractPostalPlaces } from './postal-data-parser.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'src/data/postal-places.json');
const META = path.join(ROOT, 'src/data/data-meta.json');
const SOURCE_URL = 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml';
const MIN_EXPECTED_RECORDS = 1000;

async function getXml() {
  const inputPath = process.argv[2];
  if (inputPath) {
    const resolvedPath = path.resolve(process.cwd(), inputPath);
    try {
      return await fs.readFile(resolvedPath, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(
          `Lokalna XML datoteka nije pronađena: ${resolvedPath}. ` +
          'Najprije je preuzmite ili navedite punu putanju. Primjer: ' +
          'curl -fL "https://www.posta.hr/mjestaRh.aspx?vrsta=xml" -o ./mjestaRh.xml'
        );
      }
      throw error;
    }
  }

  console.log(`Preuzimam izvorni XML: ${SOURCE_URL}`);
  const response = await fetch(SOURCE_URL, {
    headers: { 'User-Agent': 'HUB3A-PDF417-generator/2.3' },
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`Preuzimanje nije uspjelo (HTTP ${response.status}).`);
  return response.text();
}

try {
  const xml = await getXml();
  if (!xml.trim().startsWith('<')) throw new Error('Preuzeti sadržaj nije XML dokument.');

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    trimValues: true,
    textNodeName: '#text'
  });
  const parsed = parser.parse(xml);
  const places = extractPostalPlaces(parsed);
  const uniqueCodes = new Set(places.map((place) => place.postalCode));
  const uniqueOffices = new Set(places.map((place) => `${place.postalCode}|${place.postalOffice}`));

  if (places.length < MIN_EXPECTED_RECORDS || uniqueCodes.size < 100) {
    const keys = new Set();
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      Object.keys(node).forEach((key) => keys.add(key));
      Object.values(node).forEach((value) => { if (value && typeof value === 'object') visit(value); });
    };
    visit(parsed);
    throw new Error(
      `Pronađeno je ${places.length} parova i ${uniqueCodes.size} poštanskih brojeva. ` +
      `Očekivana je cjelovita baza (najmanje ${MIN_EXPECTED_RECORDS} parova). ` +
      'Službeni XML Hrvatske pošte koristi `brojPu` (poštanski broj), `nazivPu` (naziv odredišnog ureda) i `naselje` (naselje). ' +
      `Datoteka nije zamijenjena. Ključevi XML-a: ${[...keys].slice(0, 60).join(', ')}`
    );
  }

  const meta = JSON.parse(await fs.readFile(META, 'utf8'));
  const importedAt = new Date().toISOString().slice(0, 10);
  const nextMeta = {
    ...meta,
    postalPlaces: {
      status: 'full',
      importedAt,
      records: places.length,
      postalCodes: uniqueCodes.size,
      postalOffices: uniqueOffices.size,
      source: 'Hrvatska pošta – Naselje i odredišni poštanski ured (naselje, brojPu, nazivPu)',
      sourceUrl: SOURCE_URL,
      note: 'Svaki zapis sadrži naselje, poštanski broj odredišnog ureda i naziv tog ureda. Više naselja može pripadati istom uredu.'
    }
  };

  // Prvo pripremi obje datoteke i tek nakon uspješne obrade zamijeni ih.
  const outputTemporary = `${OUTPUT}.tmp`;
  const metaTemporary = `${META}.tmp`;
  await fs.writeFile(outputTemporary, `${JSON.stringify(places, null, 2)}\n`, 'utf8');
  await fs.writeFile(metaTemporary, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8');
  await fs.rename(outputTemporary, OUTPUT);
  await fs.rename(metaTemporary, META);

  console.log(`Ažuriranje dovršeno: ${places.length} naselja, ${uniqueCodes.size} različitih poštanskih brojeva i ${uniqueOffices.size} odredišnih ureda.`);
  console.log('Sljedeći korak: npm run pages:sync, zatim ponovno instalirajte site/ u granu gh-pages.');
} catch (error) {
  console.error(`Ažuriranje nije uspjelo: ${error.message}`);
  process.exitCode = 1;
}
