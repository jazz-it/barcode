import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import banks from '../src/data/banks.json' with { type: 'json' };
import postalPlaces from '../src/data/postal-places.json' with { type: 'json' };
import postalOffices from '../src/data/postal-offices.json' with { type: 'json' };
import dataMeta from '../src/data/data-meta.json' with { type: 'json' };

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = resolve(root, 'site');
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const assetVersion = packageJson.version;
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

// Svaka objava koristi verziju paketa kao cache-busting oznaku. Time mobilni
// preglednici dobivaju novi URL za CSS, JavaScript i ostale lokalne resurse,
// čak i kada se naziv datoteke nije promijenio.
async function listFilesRecursively(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listFilesRecursively(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

async function versionHtmlAssets(path) {
  let html = await readFile(path, 'utf8');
  html = html.replace(
    /(\b(?:src|href)\s*=\s*["'])(\.\/[^"']+)(["'])/g,
    (match, prefix, assetPath, suffix) => {
      const cleanPath = assetPath.split('?')[0];
      if (!/\.(?:css|js|svg)$/i.test(cleanPath)) return match;
      return `${prefix}${cleanPath}?v=${assetVersion}${suffix}`;
    }
  );
  await writeFile(path, html, 'utf8');
}

async function versionModuleImports(path) {
  let source = await readFile(path, 'utf8');
  source = source.replace(
    /(from\s*["']|import\s*["']|import\s*\(\s*["'])(\.{1,2}\/[^"']+?\.js)(?:\?[^"']*)?(["'])/g,
    (match, prefix, modulePath, suffix) => `${prefix}${modulePath}?v=${assetVersion}${suffix}`
  );
  await writeFile(path, source, 'utf8');
}

await versionHtmlAssets(resolve(root, 'index.html'));
await versionHtmlAssets(resolve(site, 'index.html'));
for (const file of await listFilesRecursively(site)) {
  if (file.endsWith('.js')) await versionModuleImports(file);
}

console.log(`Statička objava sinkronizirana u direktorij site/ (cache verzija ${assetVersion}).`);
