const pool = require('../config/db');
const { lineFor } = require('../utils/evoLine');
const { withSeries } = require('../utils/series');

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
    ORDER BY c.id`, [id]);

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
    ORDER BY c.id`, [ids]);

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

// Entrenadores del locke: el segundo solo existe en tipos de dos bitácoras (Duallocke)
async function trainersFor(body) {
  const trainer = (body.trainer || '').trim() || 'Hades';
  const t = await pool.query('SELECT max_logs FROM locke_types WHERE id = $1', [body.locke_type_id]);
  if ((t.rows[0]?.max_logs || 1) < 2) return { trainer, trainer2: null };
  const trainer2 = (body.trainer2 || '').trim();
  if (!trainer2) return { error: 'Este tipo de locke necesita un segundo entrenador' };
  if (low(trainer2) === low(trainer)) return { error: 'Los dos entrenadores deben ser distintos' };
  return { trainer, trainer2 };
}

exports.createLocke = async (req, res) => {
  const { name, locke_type_id, game, status, difficulty, rules, series_id, start_lives } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  if (badStatus(status)) return res.status(400).json(STATUS_ERROR);
  const tr = await trainersFor(req.body);
  if (tr.error) return res.status(400).json({ error: tr.error });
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
  const tr = await trainersFor(req.body);
  if (tr.error) return res.status(400).json({ error: tr.error });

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
      for (const table of ['score_logs', 'champions']) {
        await client.query(
          `UPDATE ${table} SET trainer = CASE
             WHEN lower(trainer) = lower($2) THEN $3
             WHEN $5::text IS NOT NULL AND lower(trainer) = lower($4) THEN $5
             ELSE trainer END
           WHERE locke_id = $1`,
          [req.params.id, o.trainer, tr.trainer, o.trainer2, tr.trainer2]
        );
      }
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
async function championTrainer(lockeId, wanted, championId = null) {
  const l = await pool.query('SELECT trainer, trainer2 FROM lockes WHERE id = $1', [lockeId]);
  if (!l.rows.length) return { status: 404, error: 'Locke no encontrado' };
  const allowed = [l.rows[0].trainer, l.rows[0].trainer2].filter(Boolean);
  const trainer = allowed.find((t) => low(t) === low(wanted || allowed[0]));
  if (!trainer) return { status: 400, error: `En este locke solo juegan: ${allowed.join(' y ')}` };
  const n = await pool.query(
    `SELECT COUNT(*)::int AS n FROM champions
     WHERE locke_id = $1 AND lower(trainer) = lower($2) AND ($3::int IS NULL OR id <> $3)`,
    [lockeId, trainer, championId]
  );
  if (n.rows[0].n >= MAX_CHAMPIONS)
    return { status: 409, error: `${trainer} ya tiene ${MAX_CHAMPIONS} campeones en este locke` };
  return { trainer };
}

exports.addChampion = async (req, res) => {
  const {
    nickname, species, gender, image_url, type1_id, type2_id,
    ability, ability_description, nature_id, summary, shiny,
  } = req.body;
  if (!nickname || !species || !type1_id)
    return res.status(400).json({ error: 'nickname, species y type1_id son requeridos' });
  const ct = await championTrainer(req.params.id, req.body.trainer);
  if (ct.error) return res.status(ct.status).json({ error: ct.error });
  const line = await lineFor(species);
  if (!line) {
    return res.status(503).json({
      error: 'No pude consultar PokéAPI para la línea evolutiva. Intenta de nuevo en unos segundos.',
    });
  }

  const { rows } = await pool.query(
    `INSERT INTO champions
     (locke_id, nickname, species, evo_line, gender, image_url, type1_id, type2_id,
      ability, ability_description, nature_id, summary, shiny, trainer)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [req.params.id, nickname.trim(), species, line, gender, image_url, type1_id, type2_id || null,
     ability, ability_description, nature_id || null, summary, !!shiny, ct.trainer]
  );
  res.status(201).json(rows[0]);
};

exports.updateChampion = async (req, res) => {
  const {
    nickname, species, gender, image_url, type1_id, type2_id,
    ability, ability_description, nature_id, summary, shiny,
  } = req.body;
  if (!nickname || !species || !type1_id)
    return res.status(400).json({ error: 'nickname, species y type1_id son requeridos' });
  const ct = await championTrainer(req.params.id, req.body.trainer, Number(req.params.championId));
  if (ct.error) return res.status(ct.status).json({ error: ct.error });
  const line = await lineFor(species, { table: 'champions', id: req.params.championId });
  if (!line) {
    return res.status(503).json({
      error: 'No pude consultar PokéAPI para la línea evolutiva. Intenta de nuevo en unos segundos.',
    });
  }

  const { rows } = await pool.query(
    `UPDATE champions
     SET nickname=$1, species=$2, evo_line=$3, gender=$4, image_url=$5, type1_id=$6, type2_id=$7,
         ability=$8, ability_description=$9, nature_id=$10, summary=$11, shiny=$12, trainer=$13
     WHERE id=$14 AND locke_id=$15 RETURNING *`,
    [nickname.trim(), species, line, gender, image_url, type1_id, type2_id || null,
     ability, ability_description, nature_id || null, summary, !!shiny, ct.trainer,
     req.params.championId, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
  res.json(rows[0]);
};

exports.deleteChampion = async (req, res) => {
  await pool.query('DELETE FROM champions WHERE id=$1 AND locke_id=$2',
    [req.params.championId, req.params.id]);
  res.status(204).end();
};