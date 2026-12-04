import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import banks from '../src/data/banks.json' with { type: 'json' };
import postalPlaces from '../src/data/postal-places.json' with { type: 'json' };
import postalOffices from '../src/data/postal-offices.json' with { type: 'json' };
import dataMeta from '../src/data/data-meta.json' with { type: 'json' };

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = resolve(root, 'site');
const copy = async (source, target) => {
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
};

for (const file of [
  ['src/styles.css', 'site/styles.css'],
  ['src/lib/validation.js', 'site/lib/validation.js'],
  ['src/lib/autocomplete.js', 'site/lib/autocomplete.js'],
  ['src/lib/payment-models.js', 'site/lib/payment-models.js'],
  ['src/data/currencies.js', 'site/data/currencies.js'],
  ['src/data/purpose-codes.js', 'site/data/purpose-codes.js'],
  ['public/js/pdf417.js', 'site/js/pdf417.js'],
  ['public/js/bcmath.js', 'site/js/bcmath.js'],
  ['public/js/libbcmath.js', 'site/js/libbcmath.js'],
  ['public/js/LGPL-3.0.txt', 'site/js/LGPL-3.0.txt'],
  ['public/favicon.svg', 'site/favicon.svg']
]) {
  await copy(resolve(root, file[0]), resolve(root, file[1]));
}

const moduleData = { postalPlaces, postalOffices, banks, meta: dataMeta };
const moduleText = [
  '// Automatski generirano iz src/data/*.json; nemojte ručno uređivati.',
  ...Object.entries(moduleData).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`),
  ''
].join('\n');
await writeFile(resolve(site, 'data.js'), moduleText, 'utf8');
console.log('Statička objava sinkronizirana u direktorij site/.');
