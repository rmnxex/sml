import { mkdir, readFile, writeFile } from 'node:fs/promises';

const files = [
  ['/', 'index.html', 'text/html; charset=utf-8'],
  ['/kontak', 'kontak.html', 'text/html; charset=utf-8'],
  ['admin', 'admin.html', 'text/html; charset=utf-8'],
  ['/styles.css', 'styles.css', 'text/css; charset=utf-8'],
  ['/site.js', 'site.js', 'text/javascript; charset=utf-8'],
  ['/admin.js', 'admin.js', 'text/javascript; charset=utf-8'],
  ['/consultation.js', 'consultation.js', 'text/javascript; charset=utf-8'],
  ['/assets/architecture.jpg', 'assets/architecture.jpg', 'image/jpeg', 'base64'],
  ['/assets/cargo.jpg', 'assets/cargo.jpg', 'image/jpeg', 'base64'],
  ['/assets/offshore.jpg', 'assets/offshore.jpg', 'image/jpeg', 'base64'],
  ['/assets/sml-logo.png', 'assets/sml-logo.png', 'image/png', 'base64'],
];

const assets = {};
for (const [route, file, type, encoding = 'utf8'] of files) {
  assets[route] = { type, encoding, content: await readFile(new URL(`../public/${file}`, import.meta.url), encoding) };
}
const workerPath = new URL('../worker/index.mjs', import.meta.url);
const worker = await readFile(workerPath, 'utf8');
const assetImport = "import { assets } from './assets.mjs';";
if (!worker.startsWith(assetImport)) throw new Error('Worker asset import is missing');

const dist = new URL('../dist/server/', import.meta.url);
await mkdir(dist, { recursive: true });
const output = `const assets = ${JSON.stringify(assets)};\n${worker.slice(assetImport.length)}`;
await writeFile(new URL('index.js', dist), output);
