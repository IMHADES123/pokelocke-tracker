// Genera src/data/guia.json para la sección "Guía Pokémon" a partir de los CSV oficiales de PokéAPI
// (https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv).
// Uso:  node scripts/build-guide-data.mjs            (descarga los CSV de GitHub)
//       node scripts/build-guide-data.mjs <carpeta>  (usa CSV ya descargados)
// Lo que cambia por juego (movimientos que aprende cada Pokémon) NO va aquí: se consulta a PokéAPI al abrir la ficha.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const dir = process.argv[2];
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/data/guia.json');

const EN = '9', ES = '7', LAT = '14'; // ids de idioma en PokéAPI (es-419 = español latino)

// Juegos (version groups) que se ofrecen en el selector, en orden
const GAMES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 30];

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

async function load(name) {
  const text = dir
    ? await readFile(path.join(dir, `${name}.csv`), 'utf8')
    : await (await fetch(`${BASE}/${name}.csv`)).text();
  return parseCsv(text);
}

const clean = (s) => s.replace(/[\s­]+/g, ' ').replace(/ ?- /g, '').trim();
const num = (s) => (s === '' ? null : Number(s));

// nombres por idioma: { id: { en, es, lat } }
function names(rows, idKey) {
  const out = {};
  for (const r of rows) {
    const lang = r.local_language_id;
    const k = lang === EN ? 'en' : lang === ES ? 'es' : lang === LAT ? 'lat' : null;
    if (k) (out[r[idKey]] ||= {})[k] = r.name;
  }
  return out;
}

// descripción en español del juego más reciente que la tenga
function latestText(rows, idKey, vgOrder) {
  const out = {};
  for (const r of rows) {
    if (r.language_id !== ES) continue;
    const o = vgOrder[r.version_group_id] ?? 0;
    const cur = out[r[idKey]];
    if (!cur || o > cur.o) out[r[idKey]] = { o, t: clean(r.flavor_text) };
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.t]));
}

const [
  species, speciesNames, pokemon, pTypes, pStats, pAbil, types, moves, moveNames, moveText,
  abilities, abilityNames, abilityText, vgs, versions, versionNames, machines, items, itemNames, evo,
] = await Promise.all([
  'pokemon_species', 'pokemon_species_names', 'pokemon', 'pokemon_types', 'pokemon_stats',
  'pokemon_abilities', 'types', 'moves', 'move_names', 'move_flavor_text', 'abilities', 'ability_names',
  'ability_flavor_text', 'version_groups', 'versions', 'version_names', 'machines', 'items', 'item_names',
  'pokemon_evolution',
].map(load));

const vgOrder = Object.fromEntries(vgs.map((v) => [v.id, Number(v.order)]));
const typeKey = Object.fromEntries(types.map((t) => [t.id, t.identifier[0].toUpperCase() + t.identifier.slice(1)]));
const TYPE_ES = {
  Normal: 'Normal', Fire: 'Fuego', Water: 'Agua', Electric: 'Eléctrico', Grass: 'Planta', Ice: 'Hielo',
  Fighting: 'Lucha', Poison: 'Veneno', Ground: 'Tierra', Flying: 'Volador', Psychic: 'Psíquico', Bug: 'Bicho',
  Rock: 'Roca', Ghost: 'Fantasma', Dragon: 'Dragón', Dark: 'Siniestro', Steel: 'Acero', Fairy: 'Hada',
};
const itemEs = {};
for (const r of itemNames) if (r.local_language_id === ES) itemEs[r.item_id] = r.name;
const itemId = Object.fromEntries(items.map((i) => [i.id, i.identifier]));

// ---- Movimientos
const mNames = names(moveNames, 'move_id');
const mText = latestText(moveText, 'move_id', vgOrder);
const CAT = { 1: 'estado', 2: 'fisico', 3: 'especial' };
const outMoves = moves
  .filter((m) => Number(m.id) < 10000 && mNames[m.id]?.es)
  .map((m) => ({
    id: Number(m.id), k: m.identifier, en: mNames[m.id].en, es: mNames[m.id].es, lat: mNames[m.id].lat,
    t: typeKey[m.type_id], c: CAT[m.damage_class_id], p: num(m.power), a: num(m.accuracy), pp: num(m.pp),
    pr: Number(m.priority), g: Number(m.generation_id), d: mText[m.id] || '',
  }));
const moveEs = Object.fromEntries(outMoves.map((m) => [m.id, m.es]));

// ---- Habilidades
const aNames = names(abilityNames, 'ability_id');
const aText = latestText(abilityText, 'ability_id', vgOrder);
const outAbilities = abilities
  .filter((a) => a.is_main_series === '1' && aNames[a.id]?.es)
  .map((a) => ({
    id: Number(a.id), k: a.identifier, en: aNames[a.id].en, es: aNames[a.id].es, lat: aNames[a.id].lat,
    g: Number(a.generation_id), d: aText[a.id] || '',
  }));

// ---- Pokémon (solo forma normal de cada especie)
const sNames = names(speciesNames, 'pokemon_species_id');
const defaultPoke = {};
for (const p of pokemon) if (p.is_default === '1') defaultPoke[p.species_id] = p.id;
const typesOf = {}, statsOf = {}, abilOf = {};
for (const r of pTypes) (typesOf[r.pokemon_id] ||= []).push([Number(r.slot), typeKey[r.type_id]]);
for (const r of pStats) (statsOf[r.pokemon_id] ||= [])[Number(r.stat_id) - 1] = Number(r.base_stat);
for (const r of pAbil) (abilOf[r.pokemon_id] ||= []).push([Number(r.slot), Number(r.ability_id), r.is_hidden === '1' ? 1 : 0]);

const speciesEs = Object.fromEntries(species.map((s) => [s.id, sNames[s.id]?.es || s.identifier]));
const TIME = { day: 'de día', night: 'de noche', dusk: 'al atardecer' };
const STATS_REL = { 1: 'con Ataque mayor que Defensa', '-1': 'con Defensa mayor que Ataque', 0: 'con Ataque igual a Defensa' };

function evoText(r) {
  const extra = [];
  if (r.gender_id === '1') extra.push('solo hembra');
  if (r.gender_id === '2') extra.push('solo macho');
  if (r.held_item_id) extra.push(`llevando ${itemEs[r.held_item_id] || itemId[r.held_item_id]}`);
  if (r.minimum_happiness) extra.push('con amistad alta');
  if (r.minimum_affection) extra.push('con afecto alto');
  if (r.minimum_beauty) extra.push('con belleza alta');
  if (r.time_of_day) extra.push(TIME[r.time_of_day] || r.time_of_day);
  if (r.known_move_id) extra.push(`conociendo ${moveEs[r.known_move_id] || 'un movimiento'}`);
  if (r.known_move_type_id) extra.push(`conociendo un movimiento tipo ${TYPE_ES[typeKey[r.known_move_type_id]]}`);
  if (r.location_id) extra.push('en un lugar especial del mapa');
  if (r.relative_physical_stats) extra.push(STATS_REL[r.relative_physical_stats]);
  if (r.party_species_id) extra.push(`con ${speciesEs[r.party_species_id]} en el equipo`);
  if (r.party_type_id) extra.push(`con un Pokémon tipo ${TYPE_ES[typeKey[r.party_type_id]]} en el equipo`);
  if (r.trade_species_id) extra.push(`a cambio de ${speciesEs[r.trade_species_id]}`);
  if (r.needs_overworld_rain === '1') extra.push('mientras llueve');
  if (r.turn_upside_down === '1') extra.push('con la consola boca abajo');
  if (r.used_move_id) extra.push(`tras usar ${moveEs[r.used_move_id] || 'un movimiento'} varias veces`);
  let base;
  switch (r.evolution_trigger_id) {
    case '1': base = r.minimum_level ? `Nivel ${r.minimum_level}` : 'Subir de nivel'; break;
    case '2': base = 'Intercambio'; break;
    case '3': base = `Usar ${itemEs[r.trigger_item_id] || itemId[r.trigger_item_id] || 'un objeto'}`; break;
    case '4': base = 'Aparece al evolucionar Nincada (con espacio libre y una Poké Ball)'; break;
    default: base = 'Método especial';
  }
  return [base, ...extra].join(', ');
}
const evoOf = {};
for (const r of evo) {
  const t = evoText(r);
  const list = (evoOf[r.evolved_species_id] ||= []);
  if (!list.includes(t)) list.push(t);
}
// "Subir de nivel" solo cuando no hay otra cosa más precisa
for (const k of Object.keys(evoOf)) if (evoOf[k].length > 1) evoOf[k] = evoOf[k].filter((t) => t !== 'Subir de nivel');

const pokeById = Object.fromEntries(pokemon.map((p) => [p.id, p]));
const outPokemon = species.map((s) => {
  const pid = defaultPoke[s.id];
  return {
    id: Number(s.id), k: s.identifier, en: sNames[s.id]?.en || s.identifier, es: sNames[s.id]?.es || s.identifier,
    g: Number(s.generation_id),
    t: (typesOf[pid] || []).sort((a, b) => a[0] - b[0]).map((x) => x[1]),
    s: statsOf[pid] || [],
    al: num(pokeById[pid]?.height), pe: num(pokeById[pid]?.weight), // altura en dm y peso en hg (Pokédle)
    h: (abilOf[pid] || []).sort((a, b) => a[0] - b[0]).map((x) => (x[2] ? -x[1] : x[1])), // negativa = oculta
    f: num(s.evolves_from_species_id),
    c: Number(s.evolution_chain_id),
    e: evoOf[s.id] || [],
  };
});

// ---- Juegos y MT/MO/DT por juego
const vgName = {};
const verEs = {};
for (const r of versionNames) if (r.local_language_id === ES) verEs[r.version_id] = r.name;
for (const v of versions) (vgName[v.version_group_id] ||= []).push(verEs[v.id] || v.identifier);
const outGames = GAMES.map((id) => ({
  id, k: vgs.find((v) => v.id === String(id)).identifier, n: vgName[id].join(' / '),
  g: Number(vgs.find((v) => v.id === String(id)).generation_id),
}));
const outMachines = {};
for (const m of machines) {
  if (!GAMES.includes(Number(m.version_group_id))) continue;
  const ident = itemId[m.item_id] || '';
  const pre = ident.startsWith('hm') ? 'MO' : ident.startsWith('tr') ? 'DT' : 'MT';
  const n = ident.replace(/^\D+/, '');
  (outMachines[m.version_group_id] ||= {})[m.move_id] = `${pre}${n}`;
}

const data = { games: outGames, pokemon: outPokemon, moves: outMoves, abilities: outAbilities, machines: outMachines };
await writeFile(OUT, JSON.stringify(data));
console.log(`guia.json: ${outPokemon.length} Pokémon, ${outMoves.length} movimientos, ${outAbilities.length} habilidades`);
