const pool = require('../config/db');

exports.getPokemonTypes = async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM pokemon_types ORDER BY name');
  res.json(rows);
};

exports.getNatures = async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM natures ORDER BY name');
  res.json(rows);
};

exports.getLockeTypes = async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM locke_types ORDER BY id');
  res.json(rows);
};

// "Añadir Tipo de Locke": nombre, modo de vidas y si lo juegan dos entrenadores
const LIVES_MODES = ['none', 'optional', 'required', 'series'];

exports.createLockeType = async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nombre requerido' });
  const livesMode = req.body.lives_mode || 'none';
  if (!LIVES_MODES.includes(livesMode))
    return res.status(400).json({ error: 'Modo de vidas inválido' });
  const maxLogs = req.body.max_logs === 2 ? 2 : 1;
  if (maxLogs === 2 && livesMode === 'series')
    return res.status(400).json({ error: 'Un locke de dos entrenadores no puede usar series de vidas' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO locke_types (name, lives_mode, uses_lives, max_logs)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name.trim(), livesMode, livesMode === 'series', maxLogs]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ese tipo ya existe' });
    throw err;
  }
};
