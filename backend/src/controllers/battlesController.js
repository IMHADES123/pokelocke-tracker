const pool = require('../config/db');
const { low } = require('../utils/trainers');

// Combates al mejor de 3 de un Duallocke (los dos entrenadores pueden registrarlos)

async function duallocke(id) {
  const { rows } = await pool.query(`
    SELECT l.id, l.status, l.trainer, l.trainer2, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    WHERE l.id = $1`, [id]);
  const l = rows[0];
  return l && l.max_logs > 1 && l.trainer2 ? l : null;
}

// Valida el cuerpo y devuelve los valores limpios, o un mensaje de error
function clean(body, l) {
  const winner = [l.trainer, l.trainer2].find((t) => low(t) === low(body.winner));
  if (!winner) return { error: `El ganador debe ser ${l.trainer} o ${l.trainer2}` };
  const loserRounds = Number(body.loser_rounds);
  if (![0, 1].includes(loserRounds)) return { error: 'El marcador debe ser 2-0 o 2-1' };
  const survivors = Number(body.survivors);
  if (!Number.isInteger(survivors) || survivors < 1 || survivors > 6)
    return { error: 'Los Pokémon vivos del ganador deben ser de 1 a 6' };
  const note = (body.note || '').trim() || null;
  return { values: [winner, loserRounds, survivors, note] };
}

const NOT_DUAL = { error: 'Los combates solo existen en lockes de dos entrenadores (Duallocke)' };
const CLOSED = { error: 'El locke ya terminó: sus combates son solo de lectura' };

exports.getBattles = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(404).json(NOT_DUAL);
  const { rows } = await pool.query(
    'SELECT * FROM duel_battles WHERE locke_id = $1 ORDER BY created_at, id', [l.id]);
  res.json({ trainers: [l.trainer, l.trainer2], status: l.status, battles: rows });
};

exports.addBattle = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(400).json(NOT_DUAL);
  if (l.status !== 'en_curso') return res.status(400).json(CLOSED);
  const c = clean(req.body, l);
  if (c.error) return res.status(400).json({ error: c.error });
  const { rows } = await pool.query(
    `INSERT INTO duel_battles (locke_id, winner, loser_rounds, survivors, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [l.id, ...c.values, req.user.name]);
  res.status(201).json(rows[0]);
};

exports.updateBattle = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(400).json(NOT_DUAL);
  if (l.status !== 'en_curso') return res.status(400).json(CLOSED);
  const c = clean(req.body, l);
  if (c.error) return res.status(400).json({ error: c.error });
  const { rows } = await pool.query(
    `UPDATE duel_battles SET winner = $1, loser_rounds = $2, survivors = $3, note = $4
     WHERE id = $5 AND locke_id = $6 RETURNING *`,
    [...c.values, req.params.battleId, l.id]);
  if (!rows.length) return res.status(404).json({ error: 'Combate no encontrado' });
  res.json(rows[0]);
};

exports.deleteBattle = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(400).json(NOT_DUAL);
  if (l.status !== 'en_curso') return res.status(400).json(CLOSED);
  const { rowCount } = await pool.query(
    'DELETE FROM duel_battles WHERE id = $1 AND locke_id = $2', [req.params.battleId, l.id]);
  if (!rowCount) return res.status(404).json({ error: 'Combate no encontrado' });
  res.status(204).end();
};
