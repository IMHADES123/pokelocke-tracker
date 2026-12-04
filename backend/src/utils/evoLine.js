const cache = new Map();

const norm = (s) =>
  (s || '').trim().toLowerCase().replace(/[.'’:]/g, '').replace(/\s+/g, '-');

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      if (r.status === 404) return null; // no existe, no tiene caso reintentar
    } catch { /* reintenta */ }
    await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
  }
  return null;
}

// Primera etapa de la línea evolutiva (ej: 'bulbasaur'). Devuelve null si no se pudo consultar.
async function evoLine(species) {
  const name = norm(species);
  if (!name) return null;
  if (cache.has(name)) return cache.get(name);

  const sp = await getJson(`https://pokeapi.co/api/v2/pokemon-species/${name}`);
  if (!sp?.evolution_chain?.url) return null;
  const chain = await getJson(sp.evolution_chain.url);
  const line = chain?.chain?.species?.name || null;
  if (line) cache.set(name, line);
  return line;
}

// Línea evolutiva para guardar un Pokémon sin depender de PokéAPI cuando no hace falta:
// 1) si se edita y la especie no cambió, se queda la que ya tenía;
// 2) si esa especie ya está en la base con su línea, se reusa;
// 3) solo si es nueva se consulta PokéAPI (puede devolver null si no responde).
// `current` = { table: 'champions' | 'score_pokemon', id } al editar.
async function lineFor(species, current = null) {
  const name = norm(species);
  if (!name) return null;
  const pool = require('../config/db');

  if (current) {
    const { rows } = await pool.query(
      `SELECT species, evo_line FROM ${current.table} WHERE id = $1`, [current.id]
    );
    if (rows[0]?.evo_line && norm(rows[0].species) === name) return rows[0].evo_line;
  }

  const known = await pool.query(`
    SELECT evo_line FROM (
      SELECT species, evo_line FROM score_pokemon
      UNION ALL SELECT species, evo_line FROM champions
    ) t
    WHERE evo_line IS NOT NULL
      AND regexp_replace(regexp_replace(lower(trim(species)), '[.''’:]', '', 'g'), '\\s+', '-', 'g') = $1
    LIMIT 1`, [name]);
  if (known.rows.length) {
    cache.set(name, known.rows[0].evo_line);
    return known.rows[0].evo_line;
  }

  return evoLine(species);
}

module.exports = { evoLine, lineFor };