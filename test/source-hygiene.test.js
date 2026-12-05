import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

const textExtensions = new Set([
  '.css', '.html', '.js', '.jsx', '.json', '.md', '.mjs', '.sh', '.txt', '.xml', '.yaml', '.yml'
]);

// Datoteke u public/js i site/js treće su strane (PDF417/BCMath biblioteke);
// ne mijenjamo njihov izvorni sadržaj radi provjere stila projekta.
const roots = ['src', 'site', 'test', 'scripts', 'docs'];
const rootFiles = ['README.md', 'install.sh', 'index.html', 'package.json', 'vite.config.js'];
const excludedRelativePaths = new Set([
  'site/js/bcmath.js',
  'site/js/libbcmath.js',
  'site/js/pdf417.js',
  'public/js/bcmath.js',
  'public/js/libbcmath.js',
  'public/js/pdf417.js'
]);

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(path));
    else if (entry.isFile() && textExtensions.has(extname(entry.name).toLowerCase())) files.push(path);
  }
  return files;
}

test('autorske tekstualne datoteke nemaju prazan redak na kraju', async () => {
  const files = [...rootFiles];
  for (const root of roots) files.push(...await collectFiles(root));

  const violations = [];
  for (const file of [...new Set(files)]) {
    if (excludedRelativePaths.has(file)) continue;
    const contents = await readFile(file, 'utf8');
    if (/(?:\r?\n)[\t ]*(?:\r?\n)+$/.test(contents)) {
      violations.push(relative('.', file));
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Ukloni suvišne prazne retke na kraju datoteka:\n${violations.join('\n')}`
  );
});


test('README ne održava ručni dnevnik izdanja ni verzijski banner', async () => {
  const readme = await readFile('README.md', 'utf8');
  assert.doesNotMatch(readme, /^## Izdanje \d+\.\d+\.\d+/m);
  assert.doesNotMatch(readme, /Trenutačna verzija:\s*\d+\.\d+\.\d+/i);
  assert.match(readme, /povećajte `version` u `package\.json`/);
  assert.match(readme, /npm run pages:sync/);
});
