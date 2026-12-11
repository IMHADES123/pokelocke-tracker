const pool = require('../config/db');
const { lineFor } = require('../utils/evoLine');
const { withSeries } = require('../utils/series');
const { canonicalTrainer, isMe } = require('../utils/trainers');

// Lista de lockes
exports.getLockes = async (req, res) => {
  const { rows } = await pool.query(`
    SELECT l.*, lt.name AS locke_type, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l
    LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    ORDER BY l.created_at DESC
  `);
  res.json(await withSeries(rows));
};

// Un locke con sus campeones
exports.getLockeById = async (req, res) => {
  const { id } = req.params;
  const locke = await pool.query(`
    SELECT l.*, lt.name AS locke_type, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l
    LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    WHERE l.id = $1`, [id]);
  if (!locke.rows.length) return res.status(404).json({ error: 'No encontrado' });

  const champions = await pool.query(`
    SELECT c.*,
           t1.name AS type1, t1.color AS type1_color,
           t2.name AS type2, t2.color AS type2_color,
           n.name AS nature, n.increased_stat, n.decreased_stat
    FROM champions c
    JOIN pokemon_types t1 ON t1.id = c.type1_id
    LEFT JOIN pokemon_types t2 ON t2.id = c.type2_id
    LEFT JOIN natures n ON n.id = c.nature_id
    WHERE c.locke_id = $1
    ORDER BY c.position NULLS LAST, c.id`, [id]);

  const [row] = await withSeries(locke.rows);
  res.json({ ...row, champions: champions.rows });
};

// Todos los lockes (opcionalmente de un tipo) con sus campeones, en pocas consultas
exports.getLockesFull = async (req, res) => {
  const typeId = req.query.type_id ? Number(req.query.type_id) : null;

  const lockes = await pool.query(`
    SELECT l.*, lt.name AS locke_type, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l
    LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    WHERE ($1::int IS NULL OR l.locke_type_id = $1)
    ORDER BY l.created_at DESC`, [typeId]);

  const ids = lockes.rows.map((l) => l.id);
  if (!ids.length) return res.json([]);

  const champs = await pool.query(`
    SELECT c.*,
           t1.name AS type1, t1.color AS type1_color,
           t2.name AS type2, t2.color AS type2_color,
           n.name AS nature, n.increased_stat, n.decreased_stat
    FROM champions c
    JOIN pokemon_types t1 ON t1.id = c.type1_id
    LEFT JOIN pokemon_types t2 ON t2.id = c.type2_id
    LEFT JOIN natures n ON n.id = c.nature_id
    WHERE c.locke_id = ANY($1::int[])
    ORDER BY c.position NULLS LAST, c.id`, [ids]);

  const withS = await withSeries(lockes.rows);
  res.json(withS.map((l) => ({
    ...l,
    champions: champs.rows.filter((c) => c.locke_id === l.id),
  })));
};

const low = (t) => (t || '').trim().toLowerCase();
const MAX_CHAMPIONS = 6;
const STATUSES = ['en_curso', 'ganado', 'perdido'];
const badStatus = (s) => s !== undefined && s !== null && !STATUSES.includes(s);
const STATUS_ERROR = { error: 'Estado inválido: usa en_curso, ganado o perdido' };

// Entrenadores del locke: el segundo solo existe en tipos de dos bitácoras (Duallocke).
// Ambos deben ser perfiles registrados y quien guarda debe ser uno de ellos.
async function trainersFor(body, req) {
  const trainer = await canonicalTrainer(body.trainer || req.user.name);
  if (!trainer) return { error: 'Entrenador no registrado' };
  const t = await pool.query('SELECT max_logs FROM locke_types WHERE id = $1', [body.locke_type_id]);
  let trainer2 = null;
  if ((t.rows[0]?.max_logs || 1) >= 2) {
    if (!(body.trainer2 || '').trim()) return { error: 'Este tipo de locke necesita un segundo entrenador' };
    trainer2 = await canonicalTrainer(body.trainer2);
    if (!trainer2) return { error: 'El segundo entrenador no está registrado' };
    if (low(trainer2) === low(trainer)) return { error: 'Los dos entrenadores deben ser distintos' };
  }
  if (!isMe(req, trainer) && !isMe(req, trainer2))
    return { status: 403, error: 'Solo puedes crear o editar lockes donde tú juegas' };
  return { trainer, trainer2 };
}

exports.createLocke = async (req, res) => {
  const { name, locke_type_id, game, status, difficulty, rules, series_id, start_lives } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  if (badStatus(status)) return res.status(400).json(STATUS_ERROR);
  const tr = await trainersFor(req.body, req);
  if (tr.error) return res.status(tr.status || 400).json({ error: tr.error });
  const { rows } = await pool.query(
    `INSERT INTO lockes
     (name, locke_type_id, game, status, difficulty, rules, trainer, trainer2, series_id, start_lives)
     VALUES ($1,$2,$3,COALESCE($4,'en_curso'),COALESCE($5,'Estándar'),$6,$7,$8,$9,$10) RETURNING *`,
    [name, locke_type_id, game, status, difficulty, rules,
     tr.trainer, tr.trainer2, series_id || null, start_lives || null]
  );
  res.status(201).json(rows[0]);
};

// Al renombrar un entrenador del locke, sus bitácoras y campeones lo siguen
exports.updateLocke = async (req, res) => {
  const { name, locke_type_id, game, status, difficulty, rules, series_id, start_lives } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  if (badStatus(status)) return res.status(400).json(STATUS_ERROR);
  const tr = await trainersFor(req.body, req);
  if (tr.error) return res.status(tr.status || 400).json({ error: tr.error });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const old = await client.query('SELECT trainer, trainer2 FROM lockes WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!old.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'No encontrado' });
    }
    const { rows } = await client.query(
      `UPDATE lockes
       SET name=$1, locke_type_id=$2, game=$3, status=$4, difficulty=$5, rules=$6,
           trainer=$7, trainer2=$8, series_id=$9, start_lives=$10
       WHERE id=$11 RETURNING *`,
      [name, locke_type_id, game, status, difficulty, rules,
       tr.trainer, tr.trainer2, series_id || null, start_lives || null, req.params.id]
    );
    const o = old.rows[0];
    if (o.trainer !== tr.trainer || (o.trainer2 && o.trainer2 !== tr.trainer2)) {
      // Bitácoras, campeones y ganadores de combates del Duallocke siguen al entrenador renombrado
      for (const [table, col] of [['score_logs', 'trainer'], ['champions', 'trainer'], ['duel_battles', 'winner']]) {
        await client.query(
          `UPDATE ${table} SET ${col} = CASE
             WHEN lower(${col}) = lower($2) THEN $3
             WHEN $5::text IS NOT NULL AND lower(${col}) = lower($4) THEN $5
             ELSE ${col} END
           WHERE locke_id = $1`,
          [req.params.id, o.trainer, tr.trainer, o.trainer2, tr.trainer2]
        );
      }
      await client.query(
        `UPDATE duel_rounds r SET winner = CASE
           WHEN lower(r.winner) = lower($2) THEN $3
           WHEN $5::text IS NOT NULL AND lower(r.winner) = lower($4) THEN $5
           ELSE r.winner END
         FROM duel_battles b WHERE b.id = r.battle_id AND b.locke_id = $1`,
        [req.params.id, o.trainer, tr.trainer, o.trainer2, tr.trainer2]
      );
    }
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.updateStatus = async (req, res) => {
  const { status } = req.body; // ganado | perdido | en_curso
  if (!STATUSES.includes(status)) return res.status(400).json(STATUS_ERROR);
  const { rows } = await pool.query(
    'UPDATE lockes SET status=$1 WHERE id=$2 RETURNING *',
    [status, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
  res.json(rows[0]);
};

exports.deleteLocke = async (req, res) => {
  await pool.query('DELETE FROM lockes WHERE id=$1', [req.params.id]);
  res.status(204).end();
};

// ---------- Campeones ----------
// Cada entrenador del locke tiene su propio Hall de la Fama de hasta 6 campeones
async function championTrainer(lockeId, wanted, championId = null, me = wanted) {
  const l = await pool.query('SELECT trainer, trainer2 FROM lockes WHERE id = $1', [lockeId]);
  if (!l.rows.length) return { status: 404, error: 'Locke no encontrado' };
  const allowed = [l.rows[0].trainer, l.rows[0].trainer2].filter(Boolean);
  const trainer = allowed.find((t) => low(t) === low(wanted || allowed[0]));
  if (!trainer) return { status: 400, error: `En este locke solo juegan: ${allowed.join(' y ')}` };
  if (low(trainer) !== low(me)) return { status: 403, error: 'Solo puedes registrar tus propios campeones' };
  const n = await pool.query(
    `SELECT COUNT(*)::int AS n FROM champions
     WHERE locke_id = $1 AND lower(trainer) = lower($2) AND ($3::int IS NULL OR id <> $3)`,
    [lockeId, trainer, championId]
  );
  if (n.rows[0].n >= MAX_CHAMPIONS)
    return { status: 409, error: `${trainer} ya tiene ${MAX_CHAMPIONS} campeones en este locke` };
  return { trainer };
}

const NO_LINE = {
  error: 'No pude consultar PokéAPI para la línea evolutiva. Intenta de nuevo en unos segundos.',
};

// Posición pedida (1..6) o null si no se pidió / no es válida
const parsePosition = (p) => {
  const n = Number(p);
  return Number.isInteger(n) && n >= 1 && n <= MAX_CHAMPIONS ? n : null;
};

// Guarda el campeón en la posición pedida dentro del Hall de su entrenador.
// Si otro campeón ya la ocupa, se intercambian: el otro toma la posición anterior de este
// (o la primera libre si este es nuevo o viene de otro entrenador).
async function saveWithPosition(lockeId, trainer, championId, wanted, write) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hall = await client.query(
      `SELECT id, position FROM champions
       WHERE locke_id = $1 AND lower(trainer) = lower($2) FOR UPDATE`,
      [lockeId, trainer]
    );
    const others = hall.rows.filter((c) => c.id !== championId);
    const mine = hall.rows.find((c) => c.id === championId);
    const taken = new Set(others.map((c) => c.position).filter(Boolean));
    const firstFree = (skip) => {
      for (let i = 1; i <= MAX_CHAMPIONS; i++) if (!taken.has(i) && i !== skip) return i;
      return null;
    };

    let position = wanted ?? mine?.position ?? firstFree();
    const occupant = others.find((c) => c.position === position);
    let moveTo = null;
    if (occupant) {
      if (wanted) {
        taken.delete(position);
        moveTo = mine?.position && mine.position !== position ? mine.position : firstFree(position);
        await client.query('UPDATE champions SET position = NULL WHERE id = $1', [occupant.id]);
      } else {
        position = firstFree(); // venía de otro entrenador y su número ya estaba ocupado
      }
    }

    const row = await write(client, position);
    if (row && occupant && wanted)
      await client.query('UPDATE champions SET position = $1 WHERE id = $2', [moveTo, occupant.id]);
    await client.query(row ? 'COMMIT' : 'ROLLBACK');
    return row;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

exports.addChampion = async (req, res) => {
  const {
    nickname, species, gender, image_url, type1_id, type2_id,
    ability, ability_description, nature_id, summary, shiny,
  } = req.body;
  if (!nickname || !species || !type1_id)
    return res.status(400).json({ error: 'nickname, species y type1_id son requeridos' });
  const ct = await championTrainer(req.params.id, req.body.trainer || req.user.name, null, req.user.name);
  if (ct.error) return res.status(ct.status).json({ error: ct.error });
  const line = await lineFor(species);
  if (!line) return res.status(503).json(NO_LINE);

  const row = await saveWithPosition(
    Number(req.params.id), ct.trainer, null, parsePosition(req.body.position),
    async (client, position) => (await client.query(
      `INSERT INTO champions
       (locke_id, nickname, species, evo_line, gender, image_url, type1_id, type2_id,
        ability, ability_description, nature_id, summary, shiny, trainer, position)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [req.params.id, nickname.trim(), species, line, gender, image_url, type1_id, type2_id || null,
       ability, ability_description, nature_id || null, summary, !!shiny, ct.trainer, position]
    )).rows[0]
  );
  res.status(201).json(row);
};

exports.updateChampion = async (req, res) => {
  const {
    nickname, species, gender, image_url, type1_id, type2_id,
    ability, ability_description, nature_id, summary, shiny,
  } = req.body;
  if (!nickname || !species || !type1_id)
    return res.status(400).json({ error: 'nickname, species y type1_id son requeridos' });
  const championId = Number(req.params.championId);
  const ct = await championTrainer(req.params.id, req.body.trainer || req.user.name, championId, req.user.name);
  if (ct.error) return res.status(ct.status).json({ error: ct.error });
  const line = await lineFor(species, { table: 'champions', id: req.params.championId });
  if (!line) return res.status(503).json(NO_LINE);

  const row = await saveWithPosition(
    Number(req.params.id), ct.trainer, championId, parsePosition(req.body.position),
    async (client, position) => (await client.query(
      `UPDATE champions
       SET nickname=$1, species=$2, evo_line=$3, gender=$4, image_url=$5, type1_id=$6, type2_id=$7,
           ability=$8, ability_description=$9, nature_id=$10, summary=$11, shiny=$12, trainer=$13,
           position=$14
       WHERE id=$15 AND locke_id=$16 RETURNING *`,
      [nickname.trim(), species, line, gender, image_url, type1_id, type2_id || null,
       ability, ability_description, nature_id || null, summary, !!shiny, ct.trainer, position,
       championId, req.params.id]
    )).rows[0]
  );
  if (!row) return res.status(404).json({ error: 'No encontrado' });
  res.json(row);
};

exports.deleteChampion = async (req, res) => {
  await pool.query('DELETE FROM champions WHERE id=$1 AND locke_id=$2',
    [req.params.championId, req.params.id]);
  res.status(204).end();
};