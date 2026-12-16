const pool = require('../config/db');
const { computeSeries } = require('../utils/series');

// La serie siempre es de quien la guarda
const clean = (b, me) => [
  (b.name || '').trim(),
  me,
  b.locke_type_id || null,
  Math.max(1, parseInt(b.start_lives, 10) || 50),
  Math.max(0, parseInt(b.bonus_lives, 10) || 0),
  Math.max(0, parseInt(b.bonus_if_deaths_under, 10) || 0),
];

// Series con sus lockes; cada locke trae sus Pokémon muertos (cementerio y gráfica de vidas)
exports.getSeries = async (req, res) => {
  const series = await computeSeries();
  const ids = series.flatMap((s) => s.lockes.map((l) => l.id));
  if (!ids.length) return res.json(series);
  const { rows } = await pool.query(`
    SELECT p.id, p.nickname, p.species, p.image_url, p.died_at, to_jsonb(p)->>'death_cause' AS death_cause, p.log_id, sl.locke_id
    FROM score_pokemon p JOIN score_logs sl ON sl.id = p.log_id
    WHERE p.is_dead AND sl.locke_id = ANY($1::int[])
    ORDER BY p.died_at NULLS LAST, p.id`, [ids]);
  res.json(series.map((s) => ({
    ...s,
    lockes: s.lockes.map((l) => ({ ...l, dead: rows.filter((r) => r.locke_id === l.id) })),
  })));
};

exports.createSeries = async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  const { rows } = await pool.query(
    `INSERT INTO locke_series
     (name, trainer, locke_type_id, start_lives, bonus_lives, bonus_if_deaths_under)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    clean({ bonus_lives: 3, bonus_if_deaths_under: 10, ...req.body }, req.user.name)
  );
  res.status(201).json(rows[0]);
};

exports.updateSeries = async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  const { rows } = await pool.query(
    `UPDATE locke_series
     SET name=$1, trainer=$2, locke_type_id=$3, start_lives=$4, bonus_lives=$5, bonus_if_deaths_under=$6
     WHERE id=$7 RETURNING *`,
    [...clean(req.body, req.user.name), req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: 'No encontrada' });
  res.json(rows[0]);
};

exports.deleteSeries = async (req, res) => {
  await pool.query('DELETE FROM locke_series WHERE id=$1', [req.params.id]);
  res.status(204).end();
};