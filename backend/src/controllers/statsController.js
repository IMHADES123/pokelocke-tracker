const pool = require('../config/db');

// Datos para la sección Estadísticas: filas compactas de todo lo registrado.
// El frontend las agrupa según el filtro "Mío / <el otro> / Todos".
exports.getStats = async (req, res) => {
  const [lockes, pokemon, champions, battles] = await Promise.all([
    pool.query(`
      SELECT l.id, l.name, l.game, l.status, l.difficulty, l.trainer, l.trainer2, l.start_lives, l.series_id,
             l.created_at, lt.name AS locke_type, COALESCE(lt.max_logs, 1) AS max_logs,
             COALESCE(lt.lives_mode, 'none') AS lives_mode
      FROM lockes l LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
      ORDER BY l.created_at, l.id`),
    pool.query(`
      SELECT p.id, p.nickname, p.species, COALESCE(p.evo_line, lower(p.species)) AS evo_line,
             p.image_url, p.kills, p.assists, p.mvps, p.is_dead, p.shiny, p.died_at, to_jsonb(p)->>'death_cause' AS death_cause, p.created_at,
             (p.kills + p.assists * 0.5 + p.mvps * 3)::float AS score,
             t1.name AS type1, t1.color AS type1_color, t2.name AS type2, t2.color AS type2_color,
             s.id AS log_id, s.locke_id, s.trainer
      FROM score_pokemon p
      JOIN score_logs s ON s.id = p.log_id
      LEFT JOIN pokemon_types t1 ON t1.id = p.type1_id
      LEFT JOIN pokemon_types t2 ON t2.id = p.type2_id
      ORDER BY p.id`),
    pool.query(`
      SELECT c.id, c.nickname, c.species, COALESCE(c.evo_line, lower(c.species)) AS evo_line,
             c.image_url, c.shiny, c.position, c.locke_id, c.trainer, c.ability, n.name AS nature,
             t1.name AS type1, t1.color AS type1_color, t2.name AS type2, t2.color AS type2_color
      FROM champions c
      JOIN pokemon_types t1 ON t1.id = c.type1_id
      LEFT JOIN natures n ON n.id = c.nature_id
      LEFT JOIN pokemon_types t2 ON t2.id = c.type2_id
      ORDER BY c.id`),
    pool.query(`
      SELECT b.id, b.locke_id, b.winner, b.loser_rounds,
             COALESCE((SELECT json_agg(json_build_object('winner', r.winner, 'survivors', r.survivors)
                                       ORDER BY r.round_no)
                       FROM duel_rounds r WHERE r.battle_id = b.id), '[]') AS rounds
      FROM duel_battles b ORDER BY b.id`),
  ]);
  res.json({
    lockes: lockes.rows,
    pokemon: pokemon.rows,
    champions: champions.rows,
    battles: battles.rows,
  });
};
