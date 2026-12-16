const pool = require('../config/db');
const { lineFor } = require('../utils/evoLine');
const { withSeries } = require('../utils/series');

const MAX_ACTIVE_LOGS = 5;
const STAT_FIELDS = ['kills', 'assists', 'mvps'];
const SCORE_SQL = '(kills + assists * 0.5 + mvps * 3)::float AS score';

const dupMsg = (nickname, line) =>
  `Ya existe "${nickname}" (línea de ${line}) en esta bitácora`;

const NO_LINE = {
  error: 'No pude consultar PokéAPI para la línea evolutiva. Intenta de nuevo en unos segundos.',
};

// ---------- Bitácoras ----------
exports.getLogs = async (req, res) => {
  const { rows } = await pool.query(`
    SELECT s.*, l.name AS locke_name, l.trainer AS locke_trainer, l.trainer2,
      l.status AS locke_status, l.series_id, l.start_lives, l.game, l.locke_type_id, lt.name AS locke_type,
      (SELECT COUNT(*) FROM score_pokemon p WHERE p.log_id = s.id)::int AS total,
      (SELECT COUNT(*) FROM score_pokemon p WHERE p.log_id = s.id AND p.is_dead)::int AS dead
    FROM score_logs s
    JOIN lockes l ON l.id = s.locke_id
    LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    ORDER BY s.created_at DESC`);
  res.json(await withSeries(rows));
};

exports.getLog = async (req, res) => {
  const log = await pool.query(`
    SELECT s.*, l.name AS locke_name, l.status AS locke_status, l.trainer AS locke_trainer, l.trainer2
    FROM score_logs s JOIN lockes l ON l.id = s.locke_id
    WHERE s.id = $1`, [req.params.id]);
  if (!log.rows.length) return res.status(404).json({ error: 'No encontrada' });

  const pokemon = await pool.query(`
    SELECT p.*, (p.kills + p.assists * 0.5 + p.mvps * 3)::float AS score,
           t1.name AS type1, t1.color AS type1_color,
           t2.name AS type2, t2.color AS type2_color
    FROM score_pokemon p
    LEFT JOIN pokemon_types t1 ON t1.id = p.type1_id
    LEFT JOIN pokemon_types t2 ON t2.id = p.type2_id
    WHERE p.log_id = $1
    ORDER BY p.id`, [req.params.id]);

  res.json({ ...log.rows[0], pokemon: pokemon.rows });
};

const low = (t) => (t || '').trim().toLowerCase();

// Una bitácora por entrenador en cada locke. Los lockes normales solo tienen la del
// entrenador del locke; el Duallocke (max_logs = 2) admite una para cada uno de sus dos entrenadores.
exports.createLog = async (req, res) => {
  const { locke_id, name } = req.body;
  const locke = await pool.query(`
    SELECT l.name, l.status, l.trainer, l.trainer2, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    WHERE l.id = $1`, [locke_id]);
  if (!locke.rows.length) return res.status(400).json({ error: 'Locke no válido' });
  const l = locke.rows[0];
  if (l.status !== 'en_curso')
    return res.status(400).json({ error: 'Solo puedes crear bitácoras de lockes en curso' });

  const allowed = l.max_logs > 1 && l.trainer2 ? [l.trainer, l.trainer2] : [l.trainer];
  const trainer = allowed.find((t) => low(t) === low(req.body.trainer || req.user.name));
  if (!trainer)
    return res.status(400).json({ error: `En este locke solo juegan: ${allowed.join(' y ')}` });
  if (low(trainer) !== low(req.user.name))
    return res.status(403).json({ error: 'Solo puedes crear tus propias bitácoras' });

  const count = await pool.query(`
    SELECT COUNT(*)::int AS n FROM score_logs s
    JOIN lockes l ON l.id = s.locke_id
    WHERE l.status = 'en_curso' AND lower(s.trainer) = lower($1)`, [trainer]);
  if (count.rows[0].n >= MAX_ACTIVE_LOGS)
    return res.status(409).json({
      error: `${trainer} ya tiene ${MAX_ACTIVE_LOGS} bitácoras de lockes en curso`,
    });

  try {
    const { rows } = await pool.query(
      'INSERT INTO score_logs (locke_id, name, trainer) VALUES ($1, $2, $3) RETURNING *',
      [locke_id, (name && name.trim()) || (allowed.length > 1 ? `${l.name} (${trainer})` : l.name), trainer]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505')
      return res.status(409).json({ error: `${trainer} ya tiene una bitácora en este locke` });
    throw err;
  }
};

exports.deleteLog = async (req, res) => {
  await pool.query('DELETE FROM score_logs WHERE id = $1', [req.params.id]);
  res.status(204).end();
};

// ---------- Pokémon de la bitácora ----------
const CLOSED = {
  error: 'El locke ya terminó: en el Historial solo se edita la ficha y la evolución (sin puntos)',
};

// Estado del Pokémon y de su locke. "Congelado" = muerto o de un locke terminado (Historial):
// se puede editar su ficha, pero no gana puntos (kills, asistencias, MVP y shiny no cambian).
const pokeState = async (pid) => {
  const { rows } = await pool.query(`
    SELECT p.kills, p.assists, p.mvps, p.shiny, p.is_dead, l.status
    FROM score_pokemon p
    JOIN score_logs s ON s.id = p.log_id JOIN lockes l ON l.id = s.locke_id
    WHERE p.id = $1`, [pid]);
  const st = rows[0];
  if (st) st.frozen = st.is_dead || st.status !== 'en_curso';
  return st;
};

exports.addPokemon = async (req, res) => {
  const open = await pool.query(`
    SELECT l.status FROM score_logs s JOIN lockes l ON l.id = s.locke_id WHERE s.id = $1`, [req.params.id]);
  if (open.rows[0]?.status !== 'en_curso')
    return res.status(400).json({ error: 'Solo puedes añadir Pokémon a bitácoras de lockes en curso' });
  const { nickname, species, gender, image_url, type1_id, type2_id, shiny,
          kills, assists, mvps } = req.body;
  if (!nickname || !species)
    return res.status(400).json({ error: 'nickname y species son requeridos' });
  const line = await lineFor(species);
  if (!line) return res.status(503).json(NO_LINE);
  try {
    const { rows } = await pool.query(
      `INSERT INTO score_pokemon
       (log_id, nickname, species, evo_line, gender, image_url, type1_id, type2_id, shiny,
        kills, assists, mvps)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,GREATEST(0,$10),GREATEST(0,$11),GREATEST(0,$12))
       RETURNING *, ${SCORE_SQL}`,
      [req.params.id, nickname.trim(), species, line, gender, image_url,
       type1_id || null, type2_id || null, !!shiny,
       Number(kills) || 0, Number(assists) || 0, Number(mvps) || 0]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: dupMsg(nickname, line) });
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
};

exports.updatePokemon = async (req, res) => {
  const { nickname, species, gender, image_url, type1_id, type2_id } = req.body;
  let { kills, assists, mvps, shiny } = req.body;
  if (!nickname || !species)
    return res.status(400).json({ error: 'nickname y species son requeridos' });
  const st = await pokeState(req.params.pid);
  if (!st) return res.status(404).json({ error: 'No encontrado' });
  // Muerto o del Historial: se conserva lo que da puntos
  if (st.frozen) ({ kills, assists, mvps, shiny } = st);
  const line = await lineFor(species, { table: 'score_pokemon', id: req.params.pid });
  if (!line) return res.status(503).json(NO_LINE);
  try {
    const { rows } = await pool.query(
      `UPDATE score_pokemon
       SET nickname=$1, species=$2, evo_line=$3, gender=$4, image_url=$5, type1_id=$6, type2_id=$7,
           kills=GREATEST(0,$8), assists=GREATEST(0,$9), mvps=GREATEST(0,$10), shiny=$11
       WHERE id=$12 RETURNING *, ${SCORE_SQL}`,
      [nickname.trim(), species, line, gender, image_url, type1_id || null, type2_id || null,
       kills || 0, assists || 0, mvps || 0, !!shiny, req.params.pid]
    );
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    // Editar ficha de un muerto: también se puede corregir su motivo de muerte
    if (st.is_dead && req.body.death_cause !== undefined) {
      try {
        const r = await pool.query('UPDATE score_pokemon SET death_cause = $1 WHERE id = $2 RETURNING death_cause',
          [causeOf(req.body.death_cause), req.params.pid]);
        rows[0].death_cause = r.rows[0]?.death_cause ?? null;
      } catch (e) {
        if (!noCauseColumn(e)) throw e;
      }
    }
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: dupMsg(nickname, line) });
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
};

// Sumar o restar cantidad a kills / assists / mvps
exports.changeStat = async (req, res) => {
  const { field } = req.body;
  const delta = Number(req.body.delta);
  if (!STAT_FIELDS.includes(field) || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1000)
    return res.status(400).json({ error: 'Datos inválidos' });
  const st = await pokeState(req.params.pid);
  if (st && st.status !== 'en_curso') return res.status(400).json(CLOSED);
  const { rows } = await pool.query(
    `UPDATE score_pokemon SET ${field} = GREATEST(0, ${field} + $1)
     WHERE id = $2 AND NOT is_dead RETURNING *, ${SCORE_SQL}`,
    [delta, req.params.pid]
  );
  if (!rows.length) {
    const dead = await pool.query('SELECT 1 FROM score_pokemon WHERE id = $1 AND is_dead', [req.params.pid]);
    if (dead.rows.length)
      return res.status(400).json({ error: 'No puedes sumar estadísticas a un Pokémon muerto' });
    return res.status(404).json({ error: 'No encontrado' });
  }
  res.json(rows[0]);
};

// Motivo de muerte ("Gyarados de Misty"): texto libre, opcional, máx. 120
const causeOf = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : null);
// Si aún no se corrió death_cause_v16.sql la columna no existe (42703): se guarda sin motivo
const noCauseColumn = (err) => err.code === '42703';

// Marcar muerto / revivir (al morir puede llevar death_cause; al revivir se borra)
exports.setDead = async (req, res) => {
  const dead = !!req.body.is_dead;
  const st = await pokeState(req.params.pid);
  if (!st) return res.status(404).json({ error: 'No encontrado' });
  if (st.status !== 'en_curso') return res.status(400).json(CLOSED);
  const cause = dead ? causeOf(req.body.death_cause) : null;
  let rows;
  try {
    ({ rows } = await pool.query(
      `UPDATE score_pokemon
       SET is_dead = $1::boolean, died_at = CASE WHEN $1::boolean THEN NOW() ELSE NULL END, death_cause = $3
       WHERE id = $2 RETURNING *, ${SCORE_SQL}`,
      [dead, req.params.pid, cause]
    ));
  } catch (err) {
    if (!noCauseColumn(err)) throw err;
    ({ rows } = await pool.query(
      `UPDATE score_pokemon
       SET is_dead = $1::boolean, died_at = CASE WHEN $1::boolean THEN NOW() ELSE NULL END
       WHERE id = $2 RETURNING *, ${SCORE_SQL}`,
      [dead, req.params.pid]
    ));
  }
  if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
  res.json(rows[0]);
};

exports.deletePokemon = async (req, res) => {
  await pool.query('DELETE FROM score_pokemon WHERE id = $1', [req.params.pid]);
  res.status(204).end();
};

// Evolucionar: cambia especie, imagen y tipos (la línea evolutiva no cambia)
exports.evolvePokemon = async (req, res) => {
  const { species, image_url, type1_id, type2_id } = req.body;
  if (!species) return res.status(400).json({ error: 'species requerida' });
  const { rows } = await pool.query(
    `UPDATE score_pokemon
     SET species=$1, image_url=$2, type1_id=$3, type2_id=$4
     WHERE id=$5 RETURNING *, ${SCORE_SQL}`,
    [species, image_url || null, type1_id || null, type2_id || null, req.params.pid]
  );
  if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
  res.json(rows[0]);
};