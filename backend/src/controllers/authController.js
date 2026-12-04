const pool = require('../config/db');
const { makeToken, hashPassword, checkPassword, sameKey } = require('../utils/auth');

const low = (t) => (t || '').trim().toLowerCase();
const publicTrainer = (t) => ({ id: t.id, name: t.name, color: t.color });

// Lista para la pantalla de entrada (sin datos sensibles)
exports.listTrainers = async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name, color, password_hash IS NOT NULL AS has_password FROM trainers ORDER BY id'
  );
  res.json(rows);
};

// Entrar. Si el entrenador todavía no tiene contraseña, se crea en este momento,
// pero solo si también se manda la clave del servidor (ACCESS_KEY), para que nadie más la reclame.
exports.login = async (req, res) => {
  const { name, password, access_key } = req.body;
  if (!name || !password) return res.status(400).json({ error: 'Nombre y contraseña requeridos' });
  const { rows } = await pool.query('SELECT * FROM trainers WHERE lower(name) = $1', [low(name)]);
  const t = rows[0];
  if (!t) return res.status(401).json({ error: 'Ese entrenador no existe' });

  if (!t.password_hash) {
    if (process.env.ACCESS_KEY && !sameKey(access_key, process.env.ACCESS_KEY))
      return res.status(401).json({ error: 'Para crear tu contraseña necesitas la clave de acceso', needs_key: true });
    if (password.length < 4)
      return res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres' });
    await pool.query('UPDATE trainers SET password_hash = $1 WHERE id = $2', [hashPassword(password), t.id]);
    return res.json({ token: makeToken(t), trainer: publicTrainer(t), created: true });
  }

  if (!checkPassword(password, t.password_hash))
    return res.status(401).json({ error: 'Contraseña incorrecta' });
  res.json({ token: makeToken(t), trainer: publicTrainer(t) });
};

exports.me = async (req, res) => {
  const { rows } = await pool.query('SELECT id, name, color FROM trainers WHERE id = $1', [req.user.id]);
  if (!rows.length) return res.status(401).json({ error: 'Sesión inválida' });
  res.json(rows[0]);
};

exports.changePassword = async (req, res) => {
  const { current, password } = req.body;
  if (!password || password.length < 4)
    return res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres' });
  const { rows } = await pool.query('SELECT password_hash FROM trainers WHERE id = $1', [req.user.id]);
  if (!checkPassword(current || '', rows[0]?.password_hash))
    return res.status(401).json({ error: 'La contraseña actual no es correcta' });
  await pool.query('UPDATE trainers SET password_hash = $1 WHERE id = $2', [hashPassword(password), req.user.id]);
  res.status(204).end();
};
