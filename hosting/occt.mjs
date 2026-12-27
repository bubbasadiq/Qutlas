// Puts the reader for STEP files (Open CASCADE, LGPL 2.1) where the site can serve it, as its makers ship it. It is only fetched when someone opens a STEP file.
import { copyFileSync, mkdirSync } from 'node:fs';

const from = 'node_modules/occt-import-js/dist/';
mkdirSync('public/occt', { recursive: true });
for (const file of ['occt-import-js.js', 'occt-import-js.wasm', 'occt-import-js-worker.js', 'license.occt-import-js.txt', 'license.occt.txt']) copyFileSync(from + file, `public/occt/${file}`);
