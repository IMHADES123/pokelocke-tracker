// Genera public/data/learnsets/*.json y public/data/learners.json para que la Guía funcione sin internet:
// qué movimientos aprende cada Pokémon en cada juego (nivel, MT/MO/DT, huevo, tutor) y quién aprende cada movimiento.
// Sale del CSV oficial de PokéAPI (pokemon_moves.csv) y usa los juegos y movimientos de src/data/guia.json.
// Uso:  node scripts/build-learnsets.mjs                  (descarga el CSV de GitHub)
//       node scripts/build-learnsets.mjs <pokemon_moves.csv>  (usa uno ya descargado)
//
// Formato de cada archivo de learnsets (100 Pokémon por archivo: 0.json = #1–100, 1.json = #101–200…):
//   { "<id>": { "<juego>": [[mov, nivel, mov, nivel, …], [MT…], [huevo…], [tutor…]] } }
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_moves.csv';
const OUT = path.join(ROOT, 'public/data');
export const CHUNK = 100;

const guia = JSON.parse(await readFile(path.join(ROOT, 'src/data/guia.json'), 'utf8'));
const gameKey = Object.fromEntries(guia.games.map((g) => [g.id, g.k]));
const moveIds = new Set(guia.moves.map((m) => m.id));
const maxId = guia.pokemon.length;
const METHOD = { 1: 0, 4: 1, 2: 2, 3: 3 }; // nivel, MT, huevo, tutor

const text = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await (await fetch(URL_CSV)).text();
const lines = text.split(/\r?\n/);
const head = lines[0].split(',');
const col = Object.fromEntries(head.map((h, i) => [h, i]));

const sets = {}; // id → juego → [nivel, mt, huevo, tutor]
const learners = {}; // movimiento → Set(id)
for (let i = 1; i < lines.length; i++) {
  if (!lines[i]) continue;
  const r = lines[i].split(',');
  const id = Number(r[col.pokemon_id]);
  const game = gameKey[r[col.version_group_id]];
  const method = METHOD[r[col.pokemon_move_method_id]];
  const move = Number(r[col.move_id]);
  if (id > maxId || !game || method === undefined || !moveIds.has(move)) continue;
  const lists = ((sets[id] ||= {})[game] ||= [[], [], [], []]);
  if (method === 0) lists[0].push(move, Number(r[col.level]) || 0);
  else if (!lists[method].includes(move)) lists[method].push(move);
  (learners[move] ||= new Set()).add(id);
}

await mkdir(path.join(OUT, 'learnsets'), { recursive: true });
let total = 0;
for (let c = 0; c * CHUNK < maxId; c++) {
  const part = {};
  for (let id = c * CHUNK + 1; id <= Math.min(maxId, (c + 1) * CHUNK); id++) if (sets[id]) part[id] = sets[id];
  const json = JSON.stringify(part);
  total += json.length;
  await writeFile(path.join(OUT, 'learnsets', `${c}.json`), json);
}
const lj = JSON.stringify(Object.fromEntries(Object.entries(learners).map(([m, s]) => [m, [...s].sort((a, b) => a - b)])));
await writeFile(path.join(OUT, 'learners.json'), lj);
console.log(`learnsets: ${Object.keys(sets).length} Pokémon, ${(total / 1e6).toFixed(2)} MB · learners: ${(lj.length / 1e6).toFixed(2)} MB`);
