const pool = require('../config/db');

const low = (t) => (t || '').trim().toLowerCase();

// Nombre oficial del entrenador (como está en la tabla trainers) o null si no existe
async function canonicalTrainer(name) {
  if (!low(name)) return null;
  const { rows } = await pool.query('SELECT name FROM trainers WHERE lower(name) = $1', [low(name)]);
  return rows[0]?.name || null;
}

const isMe = (req, name) => low(name) === low(req.user?.name);

module.exports = { canonicalTrainer, isMe, low };
