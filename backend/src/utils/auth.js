const crypto = require('crypto');

// Firma de sesiones. En producción define AUTH_SECRET (si falta se usa ACCESS_KEY).
const SECRET = process.env.AUTH_SECRET || process.env.ACCESS_KEY || 'pokelocke-dev';
const DAYS = 60;

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

function makeToken(trainer) {
  const payload = b64(JSON.stringify({
    id: trainer.id, name: trainer.name, exp: Date.now() + DAYS * 24 * 3600 * 1000,
  }));
  return `${payload}.${sign(payload)}`;
}

function readToken(token) {
  const [payload, sig] = (token || '').split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = (stored || '').split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

const sameKey = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

module.exports = { makeToken, readToken, hashPassword, checkPassword, sameKey };
