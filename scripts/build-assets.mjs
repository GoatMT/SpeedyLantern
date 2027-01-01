import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const carIds = ['SL-01', 'SL-02', 'SL-03'];
const ratios = [1, 0.72, 0.48, 0.30];
const useKtx2 = process.argv.includes('--ktx2');
const blenderDefault = process.platform === 'win32'
  ? 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe'
  : 'blender';
const blender = process.env.BLENDER_PATH || blenderDefault;
const cli = path.join(root, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');
const temp = await mkdtemp(path.join(os.tmpdir(), 'speedy-lantern-assets-'));

async function run(command, args, label) {
  try {
    await execFileAsync(command, args, { cwd: root, windowsHide: true, maxBuffer: 12 * 1024 * 1024 });
  } catch (error) {
    const details = [error.stdout, error.stderr].filter(Boolean).join('\n').trim();
    throw new Error(`${label} failed${details ? `:\n${details.slice(-5000)}` : ` (${error.message})`}`);
  }
}

async function transform(command, input, output, args = []) {
  await run(process.execPath, [cli, command, input, output, ...args], `gltf-transform ${command}`);
}

async function validate(input) {
  await run(process.execPath, [cli, 'validate', input, '--limit', '20'], `glTF validation for ${path.basename(input)}`);
}

async function fileSize(file) {
  return (await stat(file)).size;
}

async function blendSources(directory, parent = '') {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const sources = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    const relative = path.join(parent, entry.name);
    if (entry.isDirectory()) sources.push(...await blendSources(file, relative));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.blend')) {
      sources.push({ file, id: path.basename(entry.name, path.extname(entry.name)), subdir: path.dirname(relative) === '.' ? '' : path.dirname(relative) });
    }
  }
  return sources;
}

try {
  await access(cli);
  if (process.env.BLENDER_PATH) await access(blender);
  else if (process.platform === 'win32') await access(blender);

  if (useKtx2) {
    try {
      await execFileAsync(process.platform === 'win32' ? 'where.exe' : 'which', ['ktx'], { windowsHide: true });
    } catch {
      throw new Error('KTX2 output needs KTX-Software 4.4 or later (`ktx` on PATH). Install that tool, then rerun npm run assets:build:ktx2.');
    }
  }

  const renderScript = path.join(root, 'blender', 'export-render.py');
  const collisionScript = path.join(root, 'blender', 'export-collision.py');
  const outputRoot = path.join(root, 'public', 'models');
  const renderDir = path.join(outputRoot, 'optimized');
  const collisionDir = path.join(outputRoot, 'collision');
  await Promise.all([mkdir(renderDir, { recursive: true }), mkdir(collisionDir, { recursive: true })]);
  const sources = carIds.map(id => ({
    file: path.join(root, 'blender', 'cars', `${id}.blend`), id, subdir: '', category: 'car'
  }));
  const extras = await blendSources(path.join(root, 'blender', 'assets'));
  sources.push(...extras.map(item => ({ ...item, category: 'scanned asset' })));
  const names = sources.map(item => `${item.subdir}/${item.id}`.toLowerCase());
  if (new Set(names).size !== names.length) throw new Error('Asset names must be unique within each Blender asset folder.');
  const report = [];

  for (const item of sources) {
    const { id, file: source, subdir } = item;
    const raw = path.join(temp, `${report.length}-${id}.glb`);
    await access(source);
    await run(blender, ['--background', source, '--python', renderScript, '--', raw], `Blender render export for ${id}`);

    const assetRenderDir = path.join(renderDir, subdir);
    const assetCollisionDir = path.join(collisionDir, subdir);
    await Promise.all([mkdir(assetRenderDir, { recursive: true }), mkdir(assetCollisionDir, { recursive: true })]);
    const collision = path.join(assetCollisionDir, `${id}.collision.glb`);
    await run(blender, ['--background', source, '--python', collisionScript, '--', collision], `Blender collision export for ${id}`);

    const sizes = [];
    for (let index = 0; index < ratios.length; index++) {
      const lod = path.join(temp, `${id}.lod${index}.glb`);
      let input = raw;
      if (index > 0) {
        await transform('simplify', raw, lod, [
          '--ratio', String(ratios[index]),
          '--error', '0.025',
          '--lock-border', 'false',
        ]);
        input = lod;
      }
      const optimized = path.join(assetRenderDir, `${id}.lod${index}.glb`);
      await transform('optimize', input, optimized, [
        '--compress', 'meshopt',
        '--flatten', 'false',
        '--instance', 'false',
        '--join', 'false',
        '--palette', 'false',
        '--simplify', 'false',
        '--texture-compress', useKtx2 ? 'ktx2' : 'false',
      ]);
      await validate(optimized);
      if (index === 0) await validate(collision);
      sizes.push(await fileSize(optimized));
    }
    report.push({ id, category: item.category, subdir, lods: sizes, collision: await fileSize(collision), source: await fileSize(raw) });
  }

  const reportLines = report.map(({ id, lods, collision, source }) => {
    const mib = (n) => `${(n / 1024).toFixed(1)} KiB`;
    return `${id}: source ${mib(source)}; LOD0–3 ${lods.map(mib).join(' / ')}; collision ${mib(collision)}`;
  });
  console.log(`Built ${sources.length} Blender render models with four Meshopt-compressed LODs each and separate collision proxies.\n${reportLines.join('\n')}`);
} finally {
  await rm(temp, { recursive: true, force: true });
}
