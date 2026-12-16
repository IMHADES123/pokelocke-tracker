const pool = require('../config/db');
const { lineFor } = require('../utils/evoLine');

const MIN_POINTS = 1; // puntos mínimos para ser leyenda automática

const low = (s) => (s || '').trim().toLowerCase();
const lineOf = (x) => x.evo_line || low(x.species);
const keyOf = (trainer, line, nick) => `${low(trainer)}|${line}|${low(nick)}`;

exports.getLegends = async (req, res) => {
  const [lg, pk, ch] = await Promise.all([
    pool.query('SELECT * FROM legends'),
    pool.query(`
      SELECT p.id, p.nickname, p.species, p.evo_line, p.gender, p.image_url, p.shiny,
             (p.kills + p.assists * 0.5 + p.mvps * 3)::float AS score,
             s.name AS log_name, s.id AS log_id, s.locke_id, s.trainer, l.status AS locke_status,
             lt.name AS locke_type, t1.name AS type1, t1.color AS type1_color, t2.name AS type2, t2.color AS type2_color
      FROM score_pokemon p
      JOIN score_logs s ON s.id = p.log_id
      JOIN lockes l ON l.id = s.locke_id
      LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
      LEFT JOIN pokemon_types t1 ON t1.id = p.type1_id
      LEFT JOIN pokemon_types t2 ON t2.id = p.type2_id
      ORDER BY p.id`),
    pool.query(`
      SELECT c.id, c.nickname, c.species, c.evo_line, c.gender, c.image_url, c.shiny, c.locke_id,
             l.name AS locke_name, l.status AS locke_status, c.trainer, lt.name AS locke_type,
             t1.name AS type1, t1.color AS type1_color, t2.name AS type2, t2.color AS type2_color,
             COALESCE(c.position,
               ROW_NUMBER() OVER (PARTITION BY c.locke_id, lower(c.trainer) ORDER BY c.id)::int) AS pos
      FROM champions c JOIN lockes l ON l.id = c.locke_id
      LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
      LEFT JOIN pokemon_types t1 ON t1.id = c.type1_id
      LEFT JOIN pokemon_types t2 ON t2.id = c.type2_id
      ORDER BY c.id`),
  ]);

  // Agrupar por entrenador + línea evolutiva + nombre
  const groups = new Map();
  const bucket = (trainer, line, nick) => {
    const k = keyOf(trainer, line, nick);
    if (!groups.has(k)) {
      groups.set(k, { k, trainer: trainer.trim(), line, name: nick.trim(), runs: [], halls: [], manual: null });
    }
    return groups.get(k);
  };
  pk.rows.forEach((p) => bucket(p.trainer, lineOf(p), p.nickname).runs.push(p));
  ch.rows.forEach((c) => bucket(c.trainer, lineOf(c), c.nickname).halls.push(c));
  lg.rows.forEach((m) => {
    const g = bucket(m.trainer, lineOf(m), m.nickname);
    g.manual = m;
    g.name = m.nickname;
  });

  const result = [];
  for (const g of groups.values()) {
    const halls = g.halls.map((c) => ({
      ...c,
      points: c.locke_status === 'ganado' && c.pos <= 6 ? 7 - c.pos : 0,
    }));
    const runs = g.runs;

    const total_score = runs.reduce((a, r) => a + r.score, 0);
    const score_points = Math.floor(total_score / 100);
    const next_in = Math.round((100 - (total_score % 100)) * 10) / 10;

    // +2 por cada locke distinto donde apareció shiny
    const shinyLockes = new Set(
      [...runs, ...halls].filter((x) => x.shiny).map((x) => x.locke_id)
    );
    const shiny_count = shinyLockes.size;
    const shiny_points = shiny_count * 2;

    const win_points = halls.reduce((a, h) => a + h.points, 0);
    const extra = Number(g.manual?.extra_points) || 0;
    const total = score_points + shiny_points + win_points + extra;

    if (total < MIN_POINTS && !g.manual) continue;

    const latest = runs[runs.length - 1] || halls[halls.length - 1];
    result.push({
      id: g.manual?.id ?? null,
      key: g.k,
      auto: !g.manual,
      nickname: g.name,
      trainer: g.trainer,
      evo_line: g.line,
      extra_points: extra,
      extra_notes: g.manual?.extra_notes || null,
      // La personalizada manda; si no hay, la del último registro (PokéAPI)
      image_url: g.manual?.custom_image || latest?.image_url || null,
      custom_image: g.manual?.custom_image || null,
      gender: g.manual?.gender || latest?.gender || null,
      species: [...new Set([...runs, ...halls].map((x) => x.species))],
      // Tipos del último registro (para pintar su carta y su panel)
      type1: latest?.type1 || null,
      type1_color: latest?.type1_color || null,
      type2: latest?.type2 || null,
      type2_color: latest?.type2_color || null,
      shiny: shiny_count > 0,
      shiny_count,
      runs,
      halls,
      total_score,
      score_points,
      next_in,
      shiny_points,
      win_points,
      total,
    });
  }

  result.sort((a, b) => b.total - a.total || b.total_score - a.total_score);
  res.json(result);
};

// Combinaciones ya registradas (para elegirlas en el formulario) y entrenadores
exports.getSources = async (req, res) => {
  const entries = await pool.query(`
    SELECT DISTINCT ON (lower(t.trainer), t.evo_line, lower(t.nickname))
           t.nickname, t.trainer, t.species, t.evo_line, t.image_url
    FROM (
      SELECT p.nickname, s.trainer, p.species, COALESCE(p.evo_line, lower(p.species)) AS evo_line, p.image_url
      FROM score_pokemon p
      JOIN score_logs s ON s.id = p.log_id JOIN lockes l ON l.id = s.locke_id
      UNION ALL
      SELECT c.nickname, c.trainer, c.species, COALESCE(c.evo_line, lower(c.species)), c.image_url
      FROM champions c JOIN lockes l ON l.id = c.locke_id
    ) t
    ORDER BY lower(t.trainer), t.evo_line, lower(t.nickname)`);
  const trainers = await pool.query(`SELECT DISTINCT trainer FROM (
       SELECT trainer FROM lockes UNION SELECT trainer2 FROM lockes WHERE trainer2 IS NOT NULL
     ) t ORDER BY trainer`);
  res.json({ entries: entries.rows, trainers: trainers.rows.map((r) => r.trainer) });
};

// Crea la ficha manual, o la actualiza si ya existe esa misma clave
exports.createLegend = async (req, res) => {
  const b = req.body;
  if (!b.nickname?.trim() || !(b.evo_line || b.species?.trim()))
    return res.status(400).json({ error: 'Nombre y especie son requeridos' });
  const line = b.evo_line || (await lineFor(b.species));
  const { rows } = await pool.query(
    `INSERT INTO legends (nickname, trainer, evo_line, gender, extra_points, extra_notes)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (lower(trainer), evo_line, lower(nickname)) DO UPDATE
       SET gender = EXCLUDED.gender,
           extra_points = EXCLUDED.extra_points, extra_notes = EXCLUDED.extra_notes
     RETURNING *`,
    [b.nickname.trim(), req.user.name, line,
     b.gender || null, Number(b.extra_points) || 0, b.extra_notes || null]
  );
  res.status(201).json(rows[0]);
};

// La clave (entrenador + línea + nombre) no se edita; solo gender y extras.
// La imagen personalizada va aparte (setCustomImage) para que nada más la pise.
exports.updateLegend = async (req, res) => {
  const b = req.body;
  const { rows } = await pool.query(
    `UPDATE legends SET gender=$1, extra_points=$2, extra_notes=$3
     WHERE id=$4 RETURNING *`,
    [b.gender || null, Number(b.extra_points) || 0, b.extra_notes || null, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'No encontrada' });
  res.json(rows[0]);
};

exports.deleteLegend = async (req, res) => {
  await pool.query('DELETE FROM legends WHERE id = $1', [req.params.id]);
  res.status(204).end();
};

// ── Imagen personalizada ("Personalizar leyenda") ──
const MAX_IMAGE = 1.5 * 1024 * 1024; // 1.5 MB ya decodificada
const DATA_URL = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

// Body: { nickname, evo_line, url } o { nickname, evo_line, data: 'data:image/...;base64,...' }.
// url y data vacíos = quitar la personalizada (vuelve a la de PokéAPI).
// Si la leyenda aún no tiene ficha manual (automática), la crea con la clave del usuario.
exports.setCustomImage = async (req, res) => {
  const b = req.body;
  if (!b.nickname?.trim() || !b.evo_line?.trim())
    return res.status(400).json({ error: 'Falta el nombre o la línea evolutiva de la leyenda' });

  const url = (b.url || '').trim();
  let upload = null;
  if (b.data) {
    const m = DATA_URL.exec(b.data);
    if (!m) return res.status(400).json({ error: 'La imagen debe ser PNG, JPG, WEBP o GIF' });
    upload = { mime: m[1], bytes: Buffer.from(m[2], 'base64') };
    if (upload.bytes.length > MAX_IMAGE)
      return res.status(400).json({ error: 'La imagen pesa demasiado (máximo 1.5 MB)' });
  } else if (url && (!/^https?:\/\//i.test(url) || url.length > 2000)) {
    return res.status(400).json({ error: 'La URL debe empezar con http:// o https://' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO legends (nickname, trainer, evo_line) VALUES ($1,$2,$3)
       ON CONFLICT (lower(trainer), evo_line, lower(nickname)) DO UPDATE SET nickname = legends.nickname
       RETURNING id`,
      [b.nickname.trim(), req.user.name, b.evo_line.trim()]
    );
    const id = rows[0].id;
    let custom = url || null;
    if (upload) {
      await client.query(
        `INSERT INTO legend_images (legend_id, mime, data, updated_at) VALUES ($1,$2,$3,NOW())
         ON CONFLICT (legend_id) DO UPDATE
           SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = NOW()`,
        [id, upload.mime, upload.bytes]
      );
      custom = `/api/legend-images/${id}?v=${Date.now()}`; // ?v= para que no se vea la vieja en caché
    } else {
      await client.query('DELETE FROM legend_images WHERE legend_id = $1', [id]);
    }
    const upd = await client.query(
      'UPDATE legends SET custom_image = $1 WHERE id = $2 RETURNING *', [custom, id]
    );
    await client.query('COMMIT');
    res.json(upd.rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
};

// Pública (las <img> no mandan el token): solo devuelve la imagen subida de una leyenda
exports.getLegendImage = async (req, res) => {
  const { rows } = await pool.query(
    'SELECT mime, data FROM legend_images WHERE legend_id = $1', [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'Imagen no encontrada' });
  res.set('Content-Type', rows[0].mime);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(rows[0].data);
};
