const pool = require('../config/db');

// Minijuegos: cada partida terminada se guarda (diarios: una por entrenador y día).
const GAMES = ['pokedle', 'silueta_dia', 'silueta', 'quiz_tipos'];
const DAILY = ['pokedle', 'silueta_dia'];
const MISSING = 'Falta correr database/minigames_v19.sql en la base de datos para guardar los minijuegos';

// Fecha de hoy en hora de México (los diarios cambian a medianoche de allá)
const todayMx = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(d);
};

// Todas las partidas (son pocas): el frontend arma marcador, rachas y "hoy"
exports.getResults = async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, trainer, game, to_char(day, 'YYYY-MM-DD') AS day, won, attempts, score, detail, created_at
      FROM minigame_results ORDER BY created_at, id`);
    res.json({ today: todayMx(), results: rows });
  } catch (e) {
    if (e.code === '42P01') return res.json({ today: todayMx(), results: [], missing: MISSING });
    throw e;
  }
};

exports.saveResult = async (req, res) => {
  const b = req.body || {};
  if (!GAMES.includes(b.game)) return res.status(400).json({ error: 'Minijuego desconocido' });
  const daily = DAILY.includes(b.game);
  let day = null;
  if (daily) {
    day = String(b.day || '');
    // Se acepta ayer/hoy/mañana por si se jugó justo al cambiar de día o sin conexión
    if (![todayMx(-1), todayMx(), todayMx(1)].includes(day))
      return res.status(400).json({ error: 'Ese reto diario ya no está disponible' });
  }
  const int = (v, max) => Math.min(max, Math.max(0, parseInt(v, 10) || 0));
  let detail = b.detail && typeof b.detail === 'object' ? JSON.stringify(b.detail) : null;
  if (detail && detail.length > 4000) detail = null; // solo datos chicos (intentos, respuesta)
  try {
    const { rows } = await pool.query(
      `INSERT INTO minigame_results (trainer, game, day, won, attempts, score, detail)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, trainer, game, to_char(day, 'YYYY-MM-DD') AS day, won, attempts, score, detail, created_at`,
      [req.user.name, b.game, day, !!b.won, int(b.attempts, 50), int(b.score, 100000),
        detail]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ya jugaste el reto de hoy' });
    if (e.code === '42P01') return res.status(409).json({ error: MISSING });
    throw e;
  }
};
