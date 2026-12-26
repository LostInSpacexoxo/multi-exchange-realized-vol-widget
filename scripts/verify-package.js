import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = await mkdtemp(join(tmpdir(), 'vol-pack-'));
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    encoding: 'utf8',
  });
try {
  const [pack] = JSON.parse(
    npm('pack', '--json', '--ignore-scripts', '--pack-destination', dir),
  );
  const tarball = join(dir, pack.filename);
  const files = pack.files.map((f) => f.path);
  for (const name of [
    'dist/cli.js',
    'dist/index.js',
    'dist/index.d.ts',
    'public/widget.js',
    'public/index.html',
    'public/iframe.html',
    'public/example.json',
    'README.md',
    'LICENSE',
  ]) {
    assert.ok(files.includes(name), 'Missing ' + name);
  }
  execFileSync('tar', ['-xzf', tarball, '-C', dir]);
  for (const name of files) {
    assert.match(
      name,
      /^(?:dist\/[\w-]+(?:\.js|\.d\.ts)|public\/(?:widget\.js|index\.html|iframe\.html|example\.json)|package\.json|README\.md|LICENSE)$/,
    );
    const text = await readFile(join(dir, 'package', name), 'utf8');
    assert.ok(
      !/\/(?:workspace|home|Users|tmp)\/|[a-z]:\\Users\\|file:\/\/|BEGIN [\w ]*PRIVATE KEY|(?:api[_-]?(?:secret|key)|password|access[_-]?token)\s*["']?\s*[:=]\s*["'][^"']+|(?:gh[pousr]|npm)_[A-Za-z0-9]{30,}/i.test(
        text,
      ),
      name,
    );
    if (name.startsWith('public/'))
      assert.ok(
        !/\b(?:require\s*\(|import\s|process\.|node:|api[_-]?key|api[_-]?secret)/i.test(
          text,
        ),
        name,
      );
  }
  npm(
    'install',
    '--prefix',
    dir,
    '--no-audit',
    '--no-fund',
    '--ignore-scripts',
    tarball,
  );
  const bin = join(dir, 'node_modules', '.bin', pack.name);
  const help = execFileSync(bin, ['--help'], { cwd: dir, encoding: 'utf8' });
  assert.match(help, /snapshot/);
  const smoke = `import { exchanges, calculateMetrics, createWidgetServer, snapshot } from '${pack.name}';
    if(exchanges.length!==10 || [calculateMetrics, createWidgetServer, snapshot].some(f=>typeof f!=='function')) process.exit(1);`;
  execFileSync(process.execPath, ['--input-type=module', '-e', smoke], {
    cwd: dir,
  });
  console.log(
    pack.filename,
    files.length,
    'files. Contents, installed CLI and ESM import passed.',
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
