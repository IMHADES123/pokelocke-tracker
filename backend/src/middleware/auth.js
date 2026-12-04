const pool = require('../config/db');
const { readToken } = require('../utils/auth');
const { low } = require('../utils/trainers');

// Exige sesión: header "Authorization: Bearer <token>"
function requireUser(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = readToken(token);
  if (!user) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  req.user = user;
  next();
}

const FORBIDDEN = { error: 'Solo puedes modificar tus propias cosas' };

// Fábrica: busca los entrenadores dueños de un recurso y deja pasar solo si el usuario es uno de ellos
const owner = (sql, param) => async (req, res, next) => {
  const { rows } = await pool.query(sql, [req.params[param]]);
  if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
  const owners = Object.values(rows[0]).filter(Boolean).map(low);
  if (!owners.includes(low(req.user.name))) return res.status(403).json(FORBIDDEN);
  next();
};

const ownsLocke = owner('SELECT trainer, trainer2 FROM lockes WHERE id = $1', 'id');
const ownsLog = owner('SELECT trainer FROM score_logs WHERE id = $1', 'id');
const ownsLogPokemon = owner(
  'SELECT s.trainer FROM score_pokemon p JOIN score_logs s ON s.id = p.log_id WHERE p.id = $1', 'pid'
);
const ownsChampion = owner('SELECT trainer FROM champions WHERE id = $1', 'championId');
const ownsLegend = owner('SELECT trainer FROM legends WHERE id = $1', 'id');
const ownsSeries = owner('SELECT trainer FROM locke_series WHERE id = $1', 'id');

module.exports = {
  requireUser, FORBIDDEN, ownsLocke, ownsLog, ownsLogPokemon, ownsChampion, ownsLegend, ownsSeries,
};
