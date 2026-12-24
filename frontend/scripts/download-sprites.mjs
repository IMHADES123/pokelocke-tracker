// Descarga los sprites chicos (96 px) de los 1,025 Pokémon a public/sprites/<id>.png, los de las hembras con
// diferencias de género a public/sprites/female/<id>.png y las variedades hembra (Meowstic…) por su id (~1.1 MB).
// El service worker los guarda y, sin internet, reemplazan al arte oficial que aún no se haya visto
// (ver src/imageFallback.js). Uso: node scripts/download-sprites.mjs
import { writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENDER_DIFF, FEMALE_VARIETY } from '../src/data/genderDiff.js';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/sprites');
const SRC = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const MAX = 1025;

const jobs = [
  ...Array.from({ length: MAX }, (_, i) => [`${SRC}/${i + 1}.png`, `${i + 1}.png`]),
  ...[...GENDER_DIFF].map((id) => [`${SRC}/female/${id}.png`, `female/${id}.png`]),
  ...Object.values(FEMALE_VARIETY).map((v) => [`${SRC}/${v}.png`, `${v}.png`]),
];
await mkdir(path.join(OUT, 'female'), { recursive: true });
let done = 0;
const missing = [];
async function worker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [url, name] = job;
    const file = path.join(OUT, name);
    try { await access(file); done++; continue; } catch { /* no existe */ }
    let ok = false;
    for (let t = 0; t < 3 && !ok; t++) {
      const r = await fetch(url).catch(() => null);
      if (r?.status === 404) break; // no hay sprite de hembra: se usa el normal
      if (r?.ok) { await writeFile(file, Buffer.from(await r.arrayBuffer())); done++; ok = true; }
      else await new Promise((res) => setTimeout(res, 500 * (t + 1)));
    }
    if (!ok) missing.push(name);
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`sprites: ${done} guardados${missing.length ? ` · sin sprite: ${missing.join(', ')}` : ''}`);
