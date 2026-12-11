const pool = require('../config/db');
const { low } = require('../utils/trainers');

// Combates al mejor de 3 de un Duallocke (los dos entrenadores pueden registrarlos).
// Cada combate tiene 2 o 3 peleas, cada una con su ganador y los Pokémon que le quedaron vivos.

async function duallocke(id) {
  const { rows } = await pool.query(`
    SELECT l.id, l.status, l.trainer, l.trainer2, COALESCE(lt.max_logs, 1) AS max_logs
    FROM lockes l LEFT JOIN locke_types lt ON lt.id = l.locke_type_id
    WHERE l.id = $1`, [id]);
  const l = rows[0];
  return l && l.max_logs > 1 && l.trainer2 ? l : null;
}

// Valida las peleas y calcula ganador y marcador, o devuelve un mensaje de error
function clean(body, l) {
  const list = Array.isArray(body.rounds) ? body.rounds : [];
  const rounds = [];
  for (const [i, r] of list.entries()) {
    const winner = [l.trainer, l.trainer2].find((t) => low(t) === low(r?.winner));
    if (!winner) return { error: `Pelea ${i + 1}: el ganador debe ser ${l.trainer} o ${l.trainer2}` };
    const survivors = Number(r.survivors);
    if (!Number.isInteger(survivors) || survivors < 1 || survivors > 6)
      return { error: `Pelea ${i + 1}: los Pokémon vivos deben ser de 1 a 6` };
    rounds.push({ winner, survivors });
  }
  if (rounds.length < 2) return { error: 'Registra al menos 2 peleas' };
  const sweep = rounds[0].winner === rounds[1].winner;
  if (sweep && rounds.length !== 2)
    return { error: 'Si alguien gana las dos primeras peleas (2-0) no hay tercera' };
  if (!sweep && rounds.length !== 3)
    return { error: 'Con 1-1 hace falta la tercera pelea para decidir el combate' };

  const winner = sweep ? rounds[0].winner : rounds[2].winner;
  const note = (body.note || '').trim() || null;
  return { winner, loserRounds: sweep ? 0 : 1, rounds, note };
}

const NOT_DUAL = { error: 'Los combates solo existen en lockes de dos entrenadores (Duallocke)' };
const CLOSED = { error: 'El locke ya terminó: sus combates son solo de lectura' };

const ROUNDS_SQL = `COALESCE((
  SELECT json_agg(json_build_object('round_no', r.round_no, 'winner', r.winner, 'survivors', r.survivors)
                  ORDER BY r.round_no)
  FROM duel_rounds r WHERE r.battle_id = b.id), '[]') AS rounds`;

const one = async (id) =>
  (await pool.query(`SELECT b.*, ${ROUNDS_SQL} FROM duel_battles b WHERE b.id = $1`, [id])).rows[0];

// Guarda el combate y sus peleas en una transacción
async function save(l, c, user, battleId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let id = battleId;
    if (id) {
      const { rowCount } = await client.query(
        `UPDATE duel_battles SET winner = $1, loser_rounds = $2, survivors = NULL, note = $3
         WHERE id = $4 AND locke_id = $5`,
        [c.winner, c.loserRounds, c.note, id, l.id]);
      if (!rowCount) {
        await client.query('ROLLBACK');
        return null;
      }
      await client.query('DELETE FROM duel_rounds WHERE battle_id = $1', [id]);
    } else {
      const { rows } = await client.query(
        `INSERT INTO duel_battles (locke_id, winner, loser_rounds, note, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [l.id, c.winner, c.loserRounds, c.note, user]);
      id = rows[0].id;
    }
    for (const [i, r] of c.rounds.entries()) {
      await client.query(
        'INSERT INTO duel_rounds (battle_id, round_no, winner, survivors) VALUES ($1, $2, $3, $4)',
        [id, i + 1, r.winner, r.survivors]);
    }
    await client.query('COMMIT');
    return one(id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

exports.getBattles = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(404).json(NOT_DUAL);
  const { rows } = await pool.query(
    `SELECT b.*, ${ROUNDS_SQL} FROM duel_battles b WHERE b.locke_id = $1 ORDER BY b.created_at, b.id`,
    [l.id]);
  res.json({ trainers: [l.trainer, l.trainer2], status: l.status, battles: rows });
};

async function write(req, res, battleId) {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(400).json(NOT_DUAL);
  if (l.status !== 'en_curso') return res.status(400).json(CLOSED);
  const c = clean(req.body, l);
  if (c.error) return res.status(400).json({ error: c.error });
  const row = await save(l, c, req.user.name, battleId);
  if (!row) return res.status(404).json({ error: 'Combate no encontrado' });
  res.status(battleId ? 200 : 201).json(row);
}

exports.addBattle = (req, res) => write(req, res, null);
exports.updateBattle = (req, res) => write(req, res, req.params.battleId);

exports.deleteBattle = async (req, res) => {
  const l = await duallocke(req.params.id);
  if (!l) return res.status(400).json(NOT_DUAL);
  if (l.status !== 'en_curso') return res.status(400).json(CLOSED);
  const { rowCount } = await pool.query(
    'DELETE FROM duel_battles WHERE id = $1 AND locke_id = $2', [req.params.battleId, l.id]);
  if (!rowCount) return res.status(404).json({ error: 'Combate no encontrado' });
  res.status(204).end();
};
