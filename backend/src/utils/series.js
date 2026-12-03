const pool = require('../config/db');

// Muertes por locke (todas sus bitácoras)
async function deathsByLocke() {
  const { rows } = await pool.query(`
    SELECT sl.locke_id, COUNT(*)::int AS deaths
    FROM score_pokemon p JOIN score_logs sl ON sl.id = p.log_id
    WHERE p.is_dead GROUP BY sl.locke_id`);
  return new Map(rows.map((r) => [r.locke_id, r.deaths]));
}

// Muertes por locke y entrenador (cada bitácora tiene su entrenador)
async function deathsByTrainer() {
  const { rows } = await pool.query(`
    SELECT sl.locke_id, lower(sl.trainer) AS trainer, COUNT(*)::int AS deaths
    FROM score_pokemon p JOIN score_logs sl ON sl.id = p.log_id
    WHERE p.is_dead GROUP BY sl.locke_id, lower(sl.trainer)`);
  return new Map(rows.map((r) => [`${r.locke_id}|${r.trainer}`, r.deaths]));
}

const tkey = (lockeId, trainer) => `${lockeId}|${(trainer || '').trim().toLowerCase()}`;

const ownLives = (startLives, deaths, trainer) => ({
  name: trainer ? `Vidas de ${trainer}` : 'Vidas propias',
  start_lives: startLives,
  total_deaths: deaths,
  total_bonus: 0,
  lives: startLives - deaths,
});

// Series (Megalocke) con sus lockes, muertes, bonus y vidas actuales
async function computeSeries() {
  const [se, lk, deaths] = await Promise.all([
    pool.query(`
      SELECT s.*, lt.name AS locke_type
      FROM locke_series s LEFT JOIN locke_types lt ON lt.id = s.locke_type_id
      ORDER BY s.created_at DESC`),
    pool.query(`
      SELECT id, name, game, status, series_id FROM lockes
      WHERE series_id IS NOT NULL ORDER BY created_at, id`),
    deathsByLocke(),
  ]);

  return se.rows.map((s) => {
    const lockes = lk.rows
      .filter((l) => l.series_id === s.id)
      .map((l) => {
        const d = deaths.get(l.id) || 0;
        const bonus = l.status === 'ganado' && d < s.bonus_if_deaths_under ? s.bonus_lives : 0;
        return { ...l, deaths: d, bonus };
      });
    const total_deaths = lockes.reduce((a, l) => a + l.deaths, 0);
    const total_bonus = lockes.reduce((a, l) => a + l.bonus, 0);
    return {
      ...s, lockes, total_deaths, total_bonus,
      lives: s.start_lives - total_deaths + total_bonus,
    };
  });
}

// Agrega a cada fila el resumen de vidas en `series`:
// - con series_id: vidas compartidas de la serie (Megalocke)
// - sin serie pero con start_lives: vidas propias del locke
// - Duallocke (trainer2): cada entrenador tiene sus vidas. En filas de bitácora (traen locke_id)
//   se usan las del entrenador de la bitácora; en filas de locke se agrega `series2` para el segundo.
async function withSeries(rows) {
  const needs = rows.some((r) => r.series_id || r.start_lives);
  if (!needs) return rows;

  const [series, deaths, byTrainer] = await Promise.all([
    computeSeries(), deathsByLocke(), deathsByTrainer(),
  ]);
  const map = new Map(series.map((s) => [s.id, s]));

  return rows.map((r) => {
    if (r.series_id) {
      const s = map.get(r.series_id);
      if (!s) return r;
      const { lockes, ...brief } = s;
      return { ...r, series: brief };
    }
    if (!r.start_lives) return r;

    const isLog = r.locke_id !== undefined;
    const lockeId = isLog ? r.locke_id : r.id;
    if (!r.trainer2) {
      return { ...r, series: ownLives(r.start_lives, deaths.get(lockeId) || 0) };
    }
    const dead = (t) => byTrainer.get(tkey(lockeId, t)) || 0;
    if (isLog) return { ...r, series: ownLives(r.start_lives, dead(r.trainer), r.trainer) };
    return {
      ...r,
      series: ownLives(r.start_lives, dead(r.trainer), r.trainer),
      series2: ownLives(r.start_lives, dead(r.trainer2), r.trainer2),
    };
  });
}

module.exports = { computeSeries, withSeries };