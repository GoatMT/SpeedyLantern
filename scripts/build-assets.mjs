import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assets = ['SL-01','SL-02','SL-03'];
const lods = [
  { name: 'lod0', ratio: null, error: null },
  { name: 'lod1', ratio: 0.72, error: 0.002 },
  { name: 'lod2', ratio: 0.46, error: 0.006 },
  { name: 'lod3', ratio: 0.25, error: 0.015 }
];
const ktx2 = process.argv.includes('--ktx2');
const cli = resolve(root, 'node_modules/@gltf-transform/cli/bin/cli.js');
const outputDir = resolve(root, 'public/models/optimized');
const collisionDir = resolve(root, 'public/models/collision');
const blenderDefault = 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';
const blender = process.env.BLENDER_BIN || (existsSync(blenderDefault) ? blenderDefault : 'blender');

if (!existsSync(cli)) throw new Error('Missing glTF Transform CLI. Run npm install first.');
if (ktx2) {
  const probe = spawnSync('ktx', ['--version'], { encoding: 'utf8', windowsHide: true });
  if (probe.error || probe.status !== 0) {
    throw new Error('KTX2 texture encoding requires KTX-Software 4.4+ and its `ktx` command on PATH.');
  }
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

function validate(model) {
  const result = spawnSync(process.execPath, [cli, 'validate', model], {
    cwd: root, encoding: 'utf8', windowsHide: true
  });
  if (result.error) throw result.error;
  if (result.status !== 0 || !result.stdout.includes('No errors found.')) {
    throw new Error(`glTF validation failed for ${model}.\n${(result.stdout || '') + (result.stderr || '')}`);
  }
  console.log(`Validated ${model.split(/[\\/]/).at(-1)}.`);
}

function transform(args) {
  run(process.execPath, [cli, ...args]);
}

mkdirSync(outputDir, { recursive: true });
mkdirSync(collisionDir, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'speedy-lantern-assets-'));
try {
  for (const id of assets) {
    const blend = resolve(root, `blender/cars/${id}.blend`);
    if (!existsSync(blend)) throw new Error(`Missing Blender source for ${id}.`);
    const source = join(temp, `${id}.source.glb`);
    run(blender, ['--background', blend, '--python-exit-code', '1', '--python',
      resolve(root, 'blender/export-render.py'), '--', source]);
    const collision = resolve(collisionDir, `${id}.collision.glb`);
    run(blender, ['--background', blend, '--python-exit-code', '1', '--python',
      resolve(root, 'blender/export-collision.py'), '--', collision]);
    for (const lod of lods) {
      const raw = join(temp, `${id}.${lod.name}.raw.glb`);
      const output = resolve(outputDir, `${id}.${lod.name}.glb`);
      if (lod.ratio === null) {
        transform(['copy', source, raw]);
      } else {
        transform(['simplify', source, raw, '--ratio', String(lod.ratio), '--error', String(lod.error)]);
      }
      transform(['optimize', raw, output,
        '--compress', 'meshopt', '--texture-compress', ktx2 ? 'ktx2' : 'false',
        '--simplify', 'false', '--flatten', 'false', '--join', 'false',
        '--instance', 'false', '--palette', 'false']);
      validate(output);
      console.log(`${id} ${lod.name}: ${(statSync(output).size/1024).toFixed(1)} KB`);
    }
    validate(collision);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

console.log(`Asset pipeline complete. LODs: ${outputDir}; collision proxies: ${collisionDir}`);
