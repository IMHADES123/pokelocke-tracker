// Datos de la Guía Pokémon. El índice (nombres en inglés, español y latino, estadísticas, habilidades,
// evoluciones, movimientos y MT por juego) es estático: src/data/guia.json (scripts/build-guide-data.mjs).
// Solo los movimientos que aprende cada Pokémon y quién aprende un movimiento se consultan a PokéAPI.

let cache = null;
let loading = null;

export function loadGuia() {
  if (cache) return Promise.resolve(cache);
  loading ||= import('./data/guia.json').then((m) => {
    const d = m.default;
    const byKey = (list) => Object.fromEntries(list.map((x) => [x.k, x]));
    const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
    cache = {
      ...d,
      pokemonByKey: byKey(d.pokemon), pokemonById: byId(d.pokemon),
      moveByKey: byKey(d.moves), moveById: byId(d.moves),
      abilityByKey: byKey(d.abilities), abilityById: byId(d.abilities),
      gameByKey: byKey(d.games),
      index: [
        ...d.pokemon.map((x) => ({ kind: 'p', x, keys: keysOf(x) })),
        ...d.moves.map((x) => ({ kind: 'm', x, keys: keysOf(x) })),
        ...d.abilities.map((x) => ({ kind: 'h', x, keys: keysOf(x) })),
      ],
    };
    return cache;
  });
  return loading;
}

// "Absorbe Fuego", "absorbefuego", "flash-fire" y "Flash Fire" se comparan igual
export const normalize = (s) =>
  String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/♀/g, 'f').replace(/♂/g, 'm').replace(/[^a-z0-9]/g, '');

function keysOf(x) {
  return [...new Set([x.k, x.en, x.es, x.lat].filter(Boolean).map(normalize))];
}

// Busca en los tres idiomas. kinds: 'pmh' (Pokémon, movimientos, habilidades)
export function search(g, text, { kinds = 'pmh', limit = 12 } = {}) {
  const q = normalize(text);
  if (!q) return [];
  const out = [];
  for (const it of g.index) {
    if (!kinds.includes(it.kind)) continue;
    let rank = -1;
    for (const k of it.keys) {
      if (k === q) { rank = 0; break; }
      if (k.startsWith(q)) rank = rank === -1 ? 1 : Math.min(rank, 1);
      else if (k.includes(q) && rank === -1) rank = 2;
    }
    if (rank >= 0) out.push({ ...it, rank });
  }
  return out.sort((a, b) => a.rank - b.rank || a.x.es.length - b.x.es.length).slice(0, limit);
}

// Nombre de búsqueda → Pokémon/movimiento/habilidad (para enlaces desde la bitácora: "Mr-Mime", "electivire"…)
export function findExact(g, kind, text) {
  const q = normalize(text);
  return g.index.find((it) => it.kind === kind && it.keys.includes(q))?.x || null;
}

// Si un movimiento o habilidad tiene otro nombre en inglés o en latino, se muestra aparte
export function otherNames(x) {
  const extra = [];
  if (x.en && x.en !== x.es) extra.push({ label: 'Inglés', name: x.en });
  if (x.lat && x.lat !== x.es) extra.push({ label: 'Latino', name: x.lat });
  return extra;
}

export const artwork = (id, shiny) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${shiny ? 'shiny/' : ''}${id}.png`;
export const sprite = (id) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

const API = 'https://pokeapi.co/api/v2';
const memo = new Map();
async function getJson(url) {
  if (!memo.has(url)) {
    memo.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error('PokéAPI no respondió. Intenta de nuevo en un momento.');
      return r.json();
    }).catch((e) => {
      memo.delete(url);
      throw e instanceof TypeError ? new Error('Sin conexión con PokéAPI.') : e;
    }));
  }
  return memo.get(url);
}

const METHOD = { 'level-up': 'nivel', machine: 'mt', egg: 'huevo', tutor: 'tutor' };

// Movimientos que aprende un Pokémon, separados por juego:
// { platinum: { nivel: [{ move, level }], mt: [...], huevo: [...], tutor: [...] }, ... }
export async function fetchLearnset(g, pokemonId) {
  const d = await getJson(`${API}/pokemon/${pokemonId}`);
  const out = {};
  for (const m of d.moves) {
    const move = g.moveByKey[m.move.name];
    if (!move) continue;
    for (const v of m.version_group_details) {
      const method = METHOD[v.move_learn_method.name];
      if (!method || !g.gameByKey[v.version_group.name]) continue;
      const game = (out[v.version_group.name] ||= { nivel: [], mt: [], huevo: [], tutor: [] });
      const list = game[method];
      if (method === 'nivel') list.push({ move, level: v.level_learned_at });
      else if (!list.some((x) => x.move === move)) list.push({ move });
    }
  }
  return out;
}

// Pokémon que aprenden un movimiento (en algún juego)
export async function fetchLearners(g, moveKey) {
  const d = await getJson(`${API}/move/${moveKey}`);
  const seen = new Set();
  const out = [];
  for (const p of d.learned_by_pokemon) {
    const id = Number(p.url.match(/\/(\d+)\/?$/)[1]);
    const sp = g.pokemonById[id]; // formas alternas (id > 10000) se omiten
    if (sp && !seen.has(sp.id)) { seen.add(sp.id); out.push(sp); }
  }
  return out.sort((a, b) => a.id - b.id);
}

// Habilidades que cambian cómo le pegan los tipos (útil en Randomlocke)
export const ABILITY_DEFENSE = {
  levitate: { Ground: 0 },
  'flash-fire': { Fire: 0 },
  'well-baked-body': { Fire: 0 },
  'volt-absorb': { Electric: 0 },
  'lightning-rod': { Electric: 0 },
  'motor-drive': { Electric: 0 },
  'water-absorb': { Water: 0 },
  'storm-drain': { Water: 0 },
  'dry-skin': { Water: 0 },
  'sap-sipper': { Grass: 0 },
  'earth-eater': { Ground: 0 },
  'thick-fat': { Fire: 0.5, Ice: 0.5 },
  heatproof: { Fire: 0.5 },
  'water-bubble': { Fire: 0.5 },
  'purifying-salt': { Ghost: 0.5 },
};
