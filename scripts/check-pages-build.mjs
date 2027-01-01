import { access, readFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const html = await readFile(new URL('index.html', dist), 'utf8');
const entry = html.match(/<script\b[^>]*\bsrc="([^"]+)"/i)?.[1];

if (!entry || entry.startsWith('/') || entry.includes('/src/main.js')) {
  throw new Error(`GitHub Pages build has an invalid app entry: ${entry || 'missing'}`);
}

for (const file of ['favicon.svg', 'privacy.html', 'privacy.css', 'firebase-messaging-sw.js']) {
  try {
    await access(new URL(file, dist));
  } catch {
    throw new Error(`GitHub Pages build is missing dist/${file}`);
  }
}

for (const id of ['SL-01', 'SL-02', 'SL-03']) {
  for (let lod = 0; lod < 4; lod++) {
    const model = `models/optimized/${id}.lod${lod}.glb`;
    try {
      await access(new URL(model, dist));
    } catch {
      throw new Error(`GitHub Pages build is missing dist/${model}`);
    }
  }
  const collision = `models/collision/${id}.collision.glb`;
  try {
    await access(new URL(collision, dist));
  } catch {
    throw new Error(`GitHub Pages build is missing dist/${collision}`);
  }
}

console.log(`GitHub Pages artifact is ready (${entry}; privacy, favicon, messaging worker and optimized car assets present).`);
