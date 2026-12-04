import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, access, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const installer = join(packageRoot, 'install.sh');

function git(cwd, args, options = {}) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', ...options }).trim();
}

function gitPathExists(cwd, revisionPath) {
  const result = spawnSync('git', ['-C', cwd, 'cat-file', '-e', revisionPath], { stdio: 'ignore' });
  return result.status === 0;
}

async function createRemoteAndClone(sandbox) {
  const seed = join(sandbox, 'seed');
  const bare = join(sandbox, 'origin.git');
  const target = join(sandbox, 'working-copy');
  await mkdir(seed, { recursive: true });
  execFileSync('git', ['init', '-q', '-b', 'main', seed]);
  git(seed, ['config', 'user.email', 'test@example.invalid']);
  git(seed, ['config', 'user.name', 'Test Runner']);

  await mkdir(join(seed, '.github', 'workflows'), { recursive: true });
  await writeFile(join(seed, 'README.md'), '# Repo README\n');
  await writeFile(join(seed, '.gitignore'), 'node_modules/\ndist/\n');
  await writeFile(join(seed, 'CNAME'), 'example.test\n');
  await writeFile(join(seed, '.github', 'workflows', 'keep.yml'), 'name: keep\n');
  await writeFile(join(seed, 'old-main-file.txt'), 'old main\n');
  git(seed, ['add', '-A']);
  git(seed, ['commit', '-qm', 'Initial main']);

  execFileSync('git', ['init', '--bare', '-q', '-b', 'main', bare]);
  git(seed, ['remote', 'add', 'origin', bare]);
  git(seed, ['push', '-qu', 'origin', 'main']);

  git(seed, ['switch', '--orphan', 'gh-pages']);
  for (const entry of await readdir(seed)) {
    if (entry !== '.git') await rm(join(seed, entry), { recursive: true, force: true });
  }
  await mkdir(join(seed, '.github', 'workflows'), { recursive: true });
  await writeFile(join(seed, 'index.html'), '<h1>Old Pages</h1>\n');
  await writeFile(join(seed, 'CNAME'), 'example.test\n');
  await writeFile(join(seed, 'README.md'), '# Pages README\n');
  await writeFile(join(seed, '.github', 'workflows', 'keep.yml'), 'name: keep\n');
  await writeFile(join(seed, 'old-pages-file.txt'), 'old page\n');
  git(seed, ['add', '-A']);
  git(seed, ['commit', '-qm', 'Initial gh-pages']);
  git(seed, ['push', '-qu', 'origin', 'gh-pages']);
  git(seed, ['switch', 'main']);

  execFileSync('git', ['clone', '-q', bare, target]);
  git(target, ['config', 'user.email', 'test@example.invalid']);
  git(target, ['config', 'user.name', 'Test Runner']);
  return { seed, bare, target };
}

async function createFakeNpm(sandbox) {
  const bin = join(sandbox, 'fake-bin');
  await mkdir(bin, { recursive: true });
  const npm = join(bin, 'npm');
  await writeFile(npm, `#!/usr/bin/env bash\nset -e\ncase "$*" in\n  "run pages:sync") node "$TEST_PACKAGE_DIR/scripts/sync-pages.mjs" ;;\n  "test"|"run build") echo "Simulirana naredba: npm $*" ;;\n  *) echo "Neočekivana npm naredba u testu: $*" >&2; exit 90 ;;\nesac\n`);
  execFileSync('chmod', ['+x', npm]);
  return `${bin}:${process.env.PATH}`;
}

test('install.sh interaktivno orkestrira sinkronizaciju i push grana main i gh-pages', async (t) => {
  try {
    execFileSync('rsync', ['--version'], { stdio: 'ignore' });
  } catch {
    t.skip('rsync nije instaliran; integracijski test zahtijeva rsync.');
    return;
  }

  const sandbox = await mkdtemp(join(tmpdir(), 'hub3a-release-flow-'));
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const { bare, target } = await createRemoteAndClone(sandbox);
  const packageCopy = join(sandbox, 'barcode-generator-hr');
  await cp(packageRoot, packageCopy, { recursive: true });

  // Uvijek simuliraj mali početni ZIP. Test ne smije ovisiti o tome je li
  // stvarni paket na kojem se test pokreće već dobio potpuniji šifrarnik.
  const seedPlaces = [{ postalCode: '10000', city: 'Zagreb', postalOffice: 'Zagreb' }];
  const seedOffices = [{ postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb' }];
  const seedMetaPath = join(packageCopy, 'src/data/data-meta.json');
  const seedMeta = JSON.parse(await readFile(seedMetaPath, 'utf8'));
  seedMeta.postalPlaces = { status: 'seed', records: seedPlaces.length };
  seedMeta.postalOffices = { status: 'seed', records: seedOffices.length };
  await writeFile(join(packageCopy, 'src/data/postal-places.json'), `${JSON.stringify(seedPlaces)}\n`);
  await writeFile(join(packageCopy, 'src/data/postal-offices.json'), `${JSON.stringify(seedOffices)}\n`);
  await writeFile(seedMetaPath, `${JSON.stringify(seedMeta, null, 2)}\n`);

  const completePlaces = Array.from({ length: 1200 }, (_, index) => ({
    postalCode: String(10000 + index).padStart(5, '0'),
    city: `TEST-NASELJE-${index}`,
    postalOffice: `TEST-UREĐAJ-${index}`
  }));
  const completeOffices = Array.from({ length: 650 }, (_, index) => ({
    postalCode: String(50000 + index).padStart(5, '0'),
    postalOffice: `TEST-PO-${index}`,
    city: `TEST-MJESTO-${index}`
  }));
  const completeMeta = {
    postalPlaces: { status: 'full', importedAt: '2026-12-03', records: completePlaces.length },
    postalOffices: { status: 'full', importedAt: '2026-12-03', records: completeOffices.length }
  };
  await mkdir(join(target, 'src', 'data'), { recursive: true });
  await writeFile(join(target, 'src', 'data', 'postal-places.json'), `${JSON.stringify(completePlaces)}\n`);
  await writeFile(join(target, 'src', 'data', 'postal-offices.json'), `${JSON.stringify(completeOffices)}\n`);
  await writeFile(join(target, 'src', 'data', 'data-meta.json'), `${JSON.stringify(completeMeta)}\n`);
  git(target, ['add', 'src/data/postal-places.json', 'src/data/postal-offices.json', 'src/data/data-meta.json']);
  git(target, ['commit', '-qm', 'Store complete postal dataset']);
  git(target, ['push', '-q', 'origin', 'main']);

  await mkdir(join(target, 'node_modules'), { recursive: true });
  await writeFile(join(target, 'node_modules', 'local-marker.txt'), 'keep local modules\n');
  const path = await createFakeNpm(sandbox);
  await mkdir(join(packageCopy, 'node_modules/.bin'), { recursive: true });
  await writeFile(join(packageCopy, 'node_modules/.bin/vite'), '#!/usr/bin/env bash\nexit 0\n');
  execFileSync('chmod', ['+x', join(packageCopy, 'node_modules/.bin/vite')]);

  const installResult = spawnSync('bash', [join(packageCopy, 'install.sh'), '--yes', target], {
    env: { ...process.env, PATH: path, TEST_PACKAGE_DIR: packageCopy },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
  assert.equal(installResult.status, 0, `install.sh mora uspjeti.\nSTDOUT:\n${installResult.stdout}\nSTDERR:\n${installResult.stderr}`);
  assert.equal(JSON.parse(await readFile(join(packageCopy, 'src/data/postal-places.json'), 'utf8')).length, 1200, 'potpuniji šifrarnik naselja s main mora biti zadržan u paketu');
  assert.equal(JSON.parse(await readFile(join(packageCopy, 'src/data/postal-offices.json'), 'utf8')).length, 650, 'potpuniji šifrarnik poštanskih ureda s main mora biti zadržan u paketu');

  assert.equal(git(target, ['branch', '--show-current']), 'main', 'skripta se mora vratiti na početnu granu');
  git(target, ['fetch', 'origin']);

  const mainHtml = git(target, ['show', 'origin/main:index.html']);
  assert.match(mainHtml, /HUB3A|hub3a|PDF417/i);
  await access(join(target, 'src', 'App.jsx'));
  await access(join(target, 'scripts', 'refresh-postal-data.mjs'));
  assert.equal(JSON.parse(git(target, ['show', 'origin/main:src/data/postal-places.json'])).length, 1200, 'potpuni šifrarnik naselja mora ostati na main');
  assert.equal(JSON.parse(git(target, ['show', 'origin/main:src/data/postal-offices.json'])).length, 650, 'potpuni šifrarnik poštanskih ureda mora ostati na main');
  assert.equal(await readFile(join(target, '.github', 'workflows', 'keep.yml'), 'utf8'), 'name: keep\n');
  assert.equal(await readFile(join(target, 'CNAME'), 'utf8'), 'example.test\n');
  assert.equal(await readFile(join(target, 'node_modules', 'local-marker.txt'), 'utf8'), 'keep local modules\n');
  const excludeFile = git(target, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude']);
  const excludeContents = await readFile(excludeFile, 'utf8');
  assert.match(excludeContents, /^\/node_modules\/$/m, 'lokalni node_modules mora biti isključen za gh-pages');
  assert.match(excludeContents, /^\/dist\/$/m, 'lokalni dist mora biti isključen za gh-pages');

  const pagesHtml = git(target, ['show', 'origin/gh-pages:index.html']);
  assert.match(pagesHtml, /Generator 2D barkoda/);
  assert.match(git(target, ['show', 'origin/gh-pages:app.js']), /buildHub3ARecord/);
  assert.match(git(target, ['show', 'origin/gh-pages:data.js']), /TEST-NASELJE-1199/, 'statička objava mora sadržavati sačuvani potpuni šifrarnik naselja');
  assert.match(git(target, ['show', 'origin/gh-pages:data.js']), /TEST-PO-649/, 'statička objava mora sadržavati sačuvani potpuni šifrarnik poštanskih ureda');
  assert.equal(gitPathExists(target, 'origin/gh-pages:package.json'), false, 'razvojni package.json ne smije biti objavljen na gh-pages');
  assert.equal(git(target, ['show', 'origin/gh-pages:CNAME']), 'example.test');
  assert.equal(git(target, ['show', 'origin/gh-pages:.github/workflows/keep.yml']), 'name: keep');
  assert.equal(gitPathExists(target, 'origin/gh-pages:old-pages-file.txt'), false);
  assert.equal(gitPathExists(target, 'origin/main:old-main-file.txt'), false);

  const remoteMain = execFileSync('git', ['--git-dir', bare, 'rev-parse', 'refs/heads/main'], { encoding: 'utf8' }).trim();
  const localMain = git(target, ['rev-parse', 'main']);
  assert.equal(remoteMain, localMain, 'main mora biti pushan na origin');
  const remotePages = execFileSync('git', ['--git-dir', bare, 'rev-parse', 'refs/heads/gh-pages'], { encoding: 'utf8' }).trim();
  const trackedPages = git(target, ['rev-parse', 'origin/gh-pages']);
  assert.equal(remotePages, trackedPages, 'gh-pages mora biti pushan na origin');
});

test('install.sh prekida prije izmjena ako ciljni Git repozitorij ima nepohranjene promjene', async (t) => {
  const sandbox = await mkdtemp(join(tmpdir(), 'hub3a-dirty-release-'));
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const { target } = await createRemoteAndClone(sandbox);
  await writeFile(join(target, 'local-change.txt'), 'do not overwrite\n');

  const result = spawnSync('bash', [installer, '--allow-incomplete-postal-data', target], {
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /radno stablo nije čisto/i);
  assert.equal(await readFile(join(target, 'local-change.txt'), 'utf8'), 'do not overwrite\n');
  assert.equal(git(target, ['branch', '--show-current']), 'main');
});

test('install.sh prolazi Bash provjeru sintakse', () => {
  execFileSync('bash', ['-n', installer]);
});

test('install.sh ne blokira objavu kada su naselja potpuna, a dopunski imenik ureda početni', async (t) => {
  try {
    execFileSync('rsync', ['--version'], { stdio: 'ignore' });
  } catch {
    t.skip('rsync nije instaliran; integracijski test zahtijeva rsync.');
    return;
  }

  const sandbox = await mkdtemp(join(tmpdir(), 'hub3a-partial-office-directory-'));
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const { target } = await createRemoteAndClone(sandbox);
  const packageCopy = join(sandbox, 'barcode-generator-hr');
  await cp(packageRoot, packageCopy, { recursive: true });

  const seedPlaces = [{ postalCode: '10000', city: 'Zagreb', postalOffice: 'Zagreb' }];
  const seedOffices = [{ postalCode: '10000', city: 'Zagreb', postalOffice: 'Zagreb' }];
  const seedMetaPath = join(packageCopy, 'src/data/data-meta.json');
  const seedMeta = JSON.parse(await readFile(seedMetaPath, 'utf8'));
  seedMeta.postalPlaces = { status: 'seed', records: 1 };
  seedMeta.postalOffices = { status: 'seed', records: 1 };
  await writeFile(join(packageCopy, 'src/data/postal-places.json'), `${JSON.stringify(seedPlaces)}\n`);
  await writeFile(join(packageCopy, 'src/data/postal-offices.json'), `${JSON.stringify(seedOffices)}\n`);
  await writeFile(seedMetaPath, `${JSON.stringify(seedMeta, null, 2)}\n`);

  const completePlaces = Array.from({ length: 1200 }, (_, index) => ({
    postalCode: String(10000 + index).padStart(5, '0'),
    city: `TEST-NASELJE-${index}`,
    postalOffice: `TEST-UREĐAJ-${index}`
  }));
  const mainMeta = {
    postalPlaces: { status: 'full', importedAt: '2026-12-03', records: completePlaces.length },
    postalOffices: { status: 'seed', records: seedOffices.length }
  };
  await mkdir(join(target, 'src', 'data'), { recursive: true });
  await writeFile(join(target, 'src/data/postal-places.json'), `${JSON.stringify(completePlaces)}\n`);
  await writeFile(join(target, 'src/data/postal-offices.json'), `${JSON.stringify(seedOffices)}\n`);
  await writeFile(join(target, 'src/data/data-meta.json'), `${JSON.stringify(mainMeta)}\n`);
  git(target, ['add', 'src/data/postal-places.json', 'src/data/postal-offices.json', 'src/data/data-meta.json']);
  git(target, ['commit', '-qm', 'Store complete settlements and seed office list']);
  git(target, ['push', '-q', 'origin', 'main']);

  await mkdir(join(packageCopy, 'node_modules/.bin'), { recursive: true });
  await writeFile(join(packageCopy, 'node_modules/.bin/vite'), '#!/usr/bin/env bash\nexit 0\n');
  execFileSync('chmod', ['+x', join(packageCopy, 'node_modules/.bin/vite')]);
  const path = await createFakeNpm(sandbox);
  const result = spawnSync('bash', [join(packageCopy, 'install.sh'), '--yes', target], {
    env: { ...process.env, PATH: path, TEST_PACKAGE_DIR: packageCopy },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });

  assert.equal(result.status, 0, `objava mora uspjeti uz potpun šifrarnik naselja.\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`);
  const combinedOutput = `${result.stdout}\n${result.stderr}`;
  assert.match(combinedOutput, /Potpun šifrarnik naselja već sadrži broj i naziv odredišnog ureda/);
  assert.equal(JSON.parse(await readFile(join(packageCopy, 'src/data/postal-places.json'), 'utf8')).length, 1200);
  assert.equal(JSON.parse(await readFile(join(packageCopy, 'src/data/postal-offices.json'), 'utf8')).length, 1);
});
