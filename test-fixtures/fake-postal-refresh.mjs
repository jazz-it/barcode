import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.env.TEST_PACKAGE_DIR;
if (!root) throw new Error('TEST_PACKAGE_DIR nije postavljen.');
const dataDir = path.join(root, 'src/data');
const seedOffices = [
  { postalCode: '48000', postalOffice: 'Koprivnica', city: 'Koprivnica' },
  { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' }
];
const places = Array.from({ length: 1200 }, (_, index) => {
  const postalCode = String(48000 + (index % 600));
  const postalOffice = index % 600 === 306 ? 'Sokolovac' : `TEST-UREĐAJ-${index % 600}`;
  return {
    postalCode,
    city: index % 600 === 306 ? (index % 2 ? 'Grdak' : 'Sokolovac') : `TEST-NASELJE-${index}`,
    postalOffice
  };
});
const meta = JSON.parse(await fs.readFile(path.join(dataDir, 'data-meta.json'), 'utf8'));
meta.postalPlaces = {
  status: 'full', importedAt: '2026-12-04', records: places.length,
  postalCodes: new Set(places.map((item) => item.postalCode)).size,
  destinationOffices: new Set(places.map((item) => item.postalCode)).size
};
// Namjerno ostaje samo početni zasebni imenik: primarni XML naselja mora biti
// dovoljan za popis odredišnih ureda jer sadrži brojPu i nazivPu.
meta.postalOffices = { status: 'seed', records: seedOffices.length };
await fs.writeFile(path.join(dataDir, 'postal-places.json'), `${JSON.stringify(places)}\n`);
await fs.writeFile(path.join(dataDir, 'postal-offices.json'), `${JSON.stringify(seedOffices)}\n`);
await fs.writeFile(path.join(dataDir, 'data-meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
console.log('Simulirano osvježavanje primarnog XML-a s poljima brojPu/nazivPu; dopunski imenik ostaje početni.');
