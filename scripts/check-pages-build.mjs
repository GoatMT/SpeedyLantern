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

console.log(`GitHub Pages artifact is ready (${entry}; privacy, favicon and messaging worker present).`);
