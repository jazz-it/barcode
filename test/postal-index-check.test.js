import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const checker = join(ROOT, 'scripts/check-postal-index.mjs');

async function createFixture(root, includeSokolovac = true) {
  const data = join(root, 'data');
  await mkdir(data, { recursive: true });
  const offices = Array.from({ length: 600 }, (_, index) => ({
    postalCode: String(30000 + index).padStart(5, '0'),
    postalOffice: `Ured ${index}`,
    city: `Ured ${index}`
  }));
  offices[0] = { postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' };
  if (includeSokolovac) offices[1] = { postalCode: '48306', postalOffice: 'Sokolovac', city: 'Sokolovac' };
  await writeFile(join(data, 'postal-places.json'), JSON.stringify([]));
  await writeFile(join(data, 'postal-offices.json'), JSON.stringify(offices));
  await writeFile(join(data, 'data-meta.json'), JSON.stringify({ postalPlaces: { status: 'full' }, postalOffices: { status: 'full' } }));
  return data;
}

test('provjera indeksa prihvaća potpuni imenik s kontrolnim uredima Zagreb i Sokolovac', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'hub3a-index-valid-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const data = await createFixture(temp, true);
  const result = spawnSync(process.execPath, [checker, '--release-check'], {
    env: { ...process.env, POSTAL_DATA_DIR: data }, encoding: 'utf8'
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /10000 — Zagreb i 48306 — Sokolovac/);
});

test('provjera indeksa odbija velik, ali nepotpun imenik kojem nedostaje Sokolovac', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'hub3a-index-invalid-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const data = await createFixture(temp, false);
  const result = spawnSync(process.execPath, [checker, '--release-check'], {
    env: { ...process.env, POSTAL_DATA_DIR: data }, encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /48306 — Sokolovac/);
});
