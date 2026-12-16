const pool = require('../config/db');
const { makeToken, hashPassword, checkPassword, sameKey } = require('../utils/auth');

const low = (t) => (t || '').trim().toLowerCase();
// Datos públicos del perfil. SELECT * para que funcione aunque aún no se corra profile_v17.sql
const publicTrainer = (t) => ({
  id: t.id,
  name: t.name,
  color: t.color,
  display_name: t.display_name || null,
  title: t.title || null,
  avatar_sprite: t.avatar_sprite || null,
  avatar_custom: t.avatar_custom || null,
  photo_url: t.photo_url || null,
  buddy_name: t.buddy_name || null,
  buddy_image: t.buddy_image || null,
});

// Lista para la pantalla de entrada y para pintar perfiles (sin datos sensibles)
exports.listTrainers = async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM trainers ORDER BY id');
  res.json(rows.map((t) => ({ ...publicTrainer(t), has_password: !!t.password_hash })));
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
  const { rows } = await pool.query('SELECT * FROM trainers WHERE id = $1', [req.user.id]);
  if (!rows.length) return res.status(401).json({ error: 'Sesión inválida' });
  res.json(publicTrainer(rows[0]));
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

// ── Mi perfil ──
const HEX = /^#[0-9a-f]{6}$/i;
const SPRITE = /^[a-z0-9-]{1,40}$/;
const NEEDS_SQL = 'Falta correr database/profile_v17.sql en la base de datos';
const text = (v, max) => {
  const s = (v ?? '').toString().trim();
  return s ? s.slice(0, max) : null;
};

// Body: { color, display_name, title, avatar_sprite, buddy_name, buddy_image }. Solo el propio perfil.
exports.updateProfile = async (req, res) => {
  const b = req.body || {};
  if (b.color && !HEX.test(b.color)) return res.status(400).json({ error: 'El color debe ser como #38bdf8' });
  const sprite = text(b.avatar_sprite, 40);
  if (sprite && !SPRITE.test(sprite)) return res.status(400).json({ error: 'Personaje no válido' });
  const buddyImage = text(b.buddy_image, 2000);
  if (buddyImage && !/^(https?:\/\/|\/api\/)/i.test(buddyImage))
    return res.status(400).json({ error: 'Imagen del compañero no válida' });
  try {
    const { rows } = await pool.query(
      `UPDATE trainers SET color = COALESCE($1, color), display_name = $2, title = $3, avatar_sprite = $4,
              buddy_name = $5, buddy_image = $6
        WHERE id = $7 RETURNING *`,
      [b.color || null, text(b.display_name, 40), text(b.title, 60), sprite,
        text(b.buddy_name, 40), buddyImage, req.user.id]
    );
    res.json(publicTrainer(rows[0]));
  } catch (e) {
    if (e.code === '42703') return res.status(409).json({ error: NEEDS_SQL });
    throw e;
  }
};

// Foto de perfil. Body: { data: 'data:image/...;base64,...' } o { data: null } para quitarla.
const MAX_PHOTO = 1.5 * 1024 * 1024;
const DATA_URL = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
exports.setPhoto = async (req, res) => {
  const { data } = req.body || {};
  let upload = null;
  if (data) {
    const m = DATA_URL.exec(data);
    if (!m) return res.status(400).json({ error: 'La imagen debe ser PNG, JPG, WEBP o GIF' });
    upload = { mime: m[1], bytes: Buffer.from(m[2], 'base64') };
    if (upload.bytes.length > MAX_PHOTO)
      return res.status(400).json({ error: 'La imagen pesa demasiado (máximo 1.5 MB)' });
  }
  const id = req.user.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let url = null;
    if (upload) {
      await client.query(
        `INSERT INTO trainer_photos (trainer_id, mime, data, updated_at) VALUES ($1,$2,$3,NOW())
         ON CONFLICT (trainer_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = NOW()`,
        [id, upload.mime, upload.bytes]
      );
      url = `/api/trainer-photos/${id}?v=${Date.now()}`; // ?v= para no ver la vieja en caché
    } else {
      await client.query('DELETE FROM trainer_photos WHERE trainer_id = $1', [id]);
    }
    const { rows } = await client.query('UPDATE trainers SET photo_url = $1 WHERE id = $2 RETURNING *', [url, id]);
    await client.query('COMMIT');
    res.json(publicTrainer(rows[0]));
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '42703' || e.code === '42P01') return res.status(409).json({ error: NEEDS_SQL });
    throw e;
  } finally {
    client.release();
  }
};

// Pública (las <img> no mandan el token)
exports.getPhoto = async (req, res) => {
  const { rows } = await pool.query('SELECT mime, data FROM trainer_photos WHERE trainer_id = $1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Foto no encontrada' });
  res.set('Content-Type', rows[0].mime);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(rows[0].data);
};

// Personaje personalizado. Body: { data: 'data:image/...' } (subida), { url } (enlace) o {} para quitarlo.
// Al ponerlo queda elegido (avatar_sprite = 'custom'); al quitarlo, si estaba elegido, queda sin personaje.
const NEEDS_SQL_18 = 'Falta correr database/custom_sprite_v18.sql en la base de datos';
exports.setCustomSprite = async (req, res) => {
  const { data, url: rawUrl } = req.body || {};
  const url = (rawUrl || '').trim();
  let upload = null;
  if (data) {
    const m = DATA_URL.exec(data);
    if (!m) return res.status(400).json({ error: 'La imagen debe ser PNG, JPG, WEBP o GIF' });
    upload = { mime: m[1], bytes: Buffer.from(m[2], 'base64') };
    if (upload.bytes.length > MAX_PHOTO)
      return res.status(400).json({ error: 'La imagen pesa demasiado (máximo 1.5 MB)' });
  } else if (url && (!/^https?:\/\//i.test(url) || url.length > 2000)) {
    return res.status(400).json({ error: 'El enlace debe empezar con http:// o https://' });
  }
  const id = req.user.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let custom = url || null;
    if (upload) {
      await client.query(
        `INSERT INTO trainer_sprites (trainer_id, mime, data, updated_at) VALUES ($1,$2,$3,NOW())
         ON CONFLICT (trainer_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = NOW()`,
        [id, upload.mime, upload.bytes]
      );
      custom = `/api/trainer-sprites/${id}?v=${Date.now()}`;
    } else {
      await client.query('DELETE FROM trainer_sprites WHERE trainer_id = $1', [id]);
    }
    const { rows } = await client.query(
      `UPDATE trainers SET avatar_custom = $1,
              avatar_sprite = CASE WHEN $1::text IS NOT NULL THEN 'custom'
                                   WHEN avatar_sprite = 'custom' THEN NULL ELSE avatar_sprite END
        WHERE id = $2 RETURNING *`,
      [custom, id]
    );
    await client.query('COMMIT');
    res.json(publicTrainer(rows[0]));
  } catch (e) {
    await client.query('ROLLBACK');
    if (['42703', '42P01'].includes(e.code)) return res.status(409).json({ error: NEEDS_SQL_18 });
    throw e;
  } finally {
    client.release();
  }
};

// Pública (las <img> no mandan el token)
exports.getCustomSprite = async (req, res) => {
  const { rows } = await pool.query('SELECT mime, data FROM trainer_sprites WHERE trainer_id = $1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Imagen no encontrada' });
  res.set('Content-Type', rows[0].mime);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(rows[0].data);
};
