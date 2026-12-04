import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const packageRoot = new URL('../', import.meta.url).pathname;
const installer = join(packageRoot, 'install.sh');

 test('install.sh zamjenjuje objavu i čuva Git / Pages konfiguraciju', async (t) => {
  try {
    execFileSync('rsync', ['--version'], { stdio: 'ignore' });
  } catch {
    t.skip('rsync nije instaliran; instalacijska skripta ga zahtijeva.');
    return;
  }

  const sandbox = await mkdtemp(join(tmpdir(), 'hub3a-pages-install-'));
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const target = join(sandbox, 'pages-repo');
  await mkdir(join(target, '.github', 'workflows'), { recursive: true });
  await mkdir(target, { recursive: true });
  execFileSync('git', ['init', '-q', target]);

  const preservedFiles = [
    ['.github/workflows/pages.yml', 'name: Pages workflow\n'],
    ['.gitignore', 'node_modules/\n'],
    ['.gitattributes', '*.svg text\n'],
    ['CNAME', 'pages.example.hr\n'],
    ['README.md', '# Existing repository README\n'],
    ['LICENSE', 'Existing license\n']
  ];
  for (const [relative, content] of preservedFiles) {
    const path = join(target, relative);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, content);
  }
  await writeFile(join(target, 'index.html'), '<h1>Old deployment</h1>');
  await writeFile(join(target, 'old-bundle.js'), 'old');

  execFileSync('bash', [installer, '--yes', target], { encoding: 'utf8' });

  const deployedHtml = await readFile(join(target, 'index.html'), 'utf8');
  assert.match(deployedHtml, /Generator 2D barkoda/);
  await assert.rejects(access(join(target, 'old-bundle.js')));
  await access(join(target, '.git'));
  await access(join(target, '.nojekyll'));
  for (const [relative, expected] of preservedFiles) {
    assert.equal(await readFile(join(target, relative), 'utf8'), expected, `${relative} mora ostati nepromijenjen`);
  }
});

test('install.sh čuva i .git datoteku u Git worktree direktoriju', async (t) => {
  try {
    execFileSync('rsync', ['--version'], { stdio: 'ignore' });
  } catch {
    t.skip('rsync nije instaliran; instalacijska skripta ga zahtijeva.');
    return;
  }

  const sandbox = await mkdtemp(join(tmpdir(), 'hub3a-pages-worktree-'));
  t.after(() => rm(sandbox, { recursive: true, force: true }));
  const origin = join(sandbox, 'origin');
  const worktree = join(sandbox, 'pages-worktree');
  await mkdir(origin, { recursive: true });
  execFileSync('git', ['init', '-q', origin]);
  execFileSync('git', ['-C', origin, 'config', 'user.email', 'test@example.invalid']);
  execFileSync('git', ['-C', origin, 'config', 'user.name', 'Test']);
  await writeFile(join(origin, 'seed.txt'), 'seed');
  execFileSync('git', ['-C', origin, 'add', 'seed.txt']);
  execFileSync('git', ['-C', origin, 'commit', '-qm', 'seed']);
  execFileSync('git', ['-C', origin, 'worktree', 'add', '--detach', worktree, 'HEAD']);

  const gitPointerBefore = await readFile(join(worktree, '.git'), 'utf8');
  execFileSync('bash', [installer, '--yes', worktree], { encoding: 'utf8' });
  assert.equal(await readFile(join(worktree, '.git'), 'utf8'), gitPointerBefore);
  assert.match(await readFile(join(worktree, 'index.html'), 'utf8'), /Generator 2D barkoda/);
});
