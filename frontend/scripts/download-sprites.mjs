// Descarga los sprites chicos (96 px) de los 1,025 Pokémon a public/sprites/<id>.png (~2 MB en total).
// El service worker los guarda y, sin internet, reemplazan al arte oficial que aún no se haya visto
// (ver src/imageFallback.js). Uso: node scripts/download-sprites.mjs
import { writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/sprites');
const URL = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const MAX = 1025;

await mkdir(OUT, { recursive: true });
let done = 0;
const queue = Array.from({ length: MAX }, (_, i) => i + 1);
async function worker() {
  for (let id = queue.shift(); id; id = queue.shift()) {
    const file = path.join(OUT, `${id}.png`);
    try { await access(file); done++; continue; } catch { /* no existe */ }
    for (let t = 0; t < 3; t++) {
      const r = await fetch(URL(id)).catch(() => null);
      if (r?.ok) { await writeFile(file, Buffer.from(await r.arrayBuffer())); done++; break; }
      await new Promise((ok) => setTimeout(ok, 500 * (t + 1)));
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`sprites: ${done}/${MAX}`);
