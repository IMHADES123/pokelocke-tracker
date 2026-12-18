// Minijuegos: utilidades compartidas (día de México, Pokémon del día, Pokédle, quiz de tipos, marcador).
import { TYPES, TYPE_BY_KEY, effectiveness, multLabel } from './data/typeChart';
import { normalize } from './guia';

export const GAMES = {
  pokedle: { key: 'pokedle', title: 'Pokédle', icon: '🧩', color: '#22c55e', daily: true, tries: 8 },
  silueta_dia: { key: 'silueta_dia', title: 'Silueta del día', icon: '❓', color: '#a855f7', daily: true, tries: 3 },
  silueta: { key: 'silueta', title: '¿Quién es ese Pokémon?', icon: '🌑', color: '#6366f1', lives: 3 },
  quiz_tipos: { key: 'quiz_tipos', title: 'Quiz de tipos', icon: '⚔️', color: '#f97316', lives: 3 },
};
export const DAILY_KEYS = ['pokedle', 'silueta_dia'];
export const ENDLESS_KEYS = ['silueta', 'quiz_tipos'];

// ---- Día (en hora de México: los retos cambian a medianoche de allá, igual para los dos)
const TZ = 'America/Mexico_City';
export const dayKey = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
export const addDays = (day, n) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Tiempo que falta para el siguiente reto (hh:mm:ss)
export function untilTomorrow(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(now).map((p) => [p.type, Number(p.value)]));
  const left = 86400 - (parts.hour * 3600 + parts.minute * 60 + parts.second);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(left / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
}

// ---- Azar con semilla (el reto del día sale igual en todos los dispositivos)
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function seeded(seed) {
  let a = hashStr(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Pokémon del reto diario (cada minijuego tiene el suyo)
export const dailyPokemon = (g, game, day) => g.pokemon[Math.floor(seeded(`${game}:${day}`)() * g.pokemon.length)];

// ---- Pokédle: compara un intento con la respuesta
// Cada pista: { v: texto, s: 'ok' | 'near' | 'no', dir: '↑' | '↓' | '' }
const fmtM = (dm) => `${(dm / 10).toLocaleString('es-MX', { maximumFractionDigits: 1 })} m`;
const fmtKg = (hg) => `${(hg / 10).toLocaleString('es-MX', { maximumFractionDigits: 1 })} kg`;
const typeLabel = (k) => (k ? TYPE_BY_KEY[k]?.label || k : 'Ninguno');

function numClue(guess, answer, near, fmt) {
  const dir = guess === answer ? '' : guess < answer ? '↑' : '↓';
  const s = guess === answer ? 'ok' : Math.abs(guess - answer) <= near ? 'near' : 'no';
  return { v: fmt(guess), s, dir };
}

export function pokedleClues(guess, answer) {
  const typeClue = (i) => {
    const t = guess.t[i] || null;
    const s = t === (answer.t[i] || null) ? 'ok' : t && answer.t.includes(t) ? 'near' : 'no';
    return { v: typeLabel(t), s, k: t };
  };
  return {
    t1: typeClue(0),
    t2: typeClue(1),
    gen: numClue(guess.g, answer.g, 1, (n) => `Gen ${n}`),
    al: numClue(guess.al, answer.al, Math.max(2, Math.round(answer.al * 0.2)), fmtM),
    pe: numClue(guess.pe, answer.pe, Math.max(10, Math.round(answer.pe * 0.2)), fmtKg),
  };
}
export const POKEDLE_COLS = [
  { k: 't1', label: 'Tipo 1' }, { k: 't2', label: 'Tipo 2' }, { k: 'gen', label: 'Gen.' },
  { k: 'al', label: 'Altura' }, { k: 'pe', label: 'Peso' },
];

// Intentos como cuadritos de color (se muestran al otro cuando ya terminó el suyo)
const MARK = { ok: '🟩', near: '🟨', no: '🟥' };
export function pokedleGrid(g, answer, ids) {
  return ids.map((id) => (id === answer.id
    ? '🟩🟩🟩🟩🟩'
    : POKEDLE_COLS.map((col) => MARK[pokedleClues(g.pokemonById[id], answer)[col.k].s]).join('')));
}
export const siluetaGrid = (r) => [
  [...Array(Math.max(0, r.attempts - (r.won ? 1 : 0))).fill('❌'), ...(r.won ? ['✅'] : [])].join(''),
];
export const GENS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// ---- Buscar Pokémon por nombre (inglés o español), sin imágenes para no dar pistas
export function searchPokemon(g, text, limit = 6) {
  const q = normalize(text);
  if (!q) return [];
  const out = [];
  for (const p of g.pokemon) {
    const keys = [p.es, p.en, p.k].map(normalize);
    const rank = keys.includes(q) ? 0 : keys.some((k) => k.startsWith(q)) ? 1 : keys.some((k) => k.includes(q)) ? 2 : -1;
    if (rank >= 0) out.push({ p, rank });
  }
  return out.sort((a, b) => a.rank - b.rank || a.p.es.length - b.p.es.length).slice(0, limit).map((x) => x.p);
}

// ---- Quiz de tipos: genera preguntas con la tabla de tipos (y Pokémon reales de la Guía)
const MULTS = [4, 2, 1, 0.5, 0.25, 0];
const tl = (k) => TYPE_BY_KEY[k].label;
const keys = TYPES.map((t) => t.key);

function typeOptions(correct, wrongPool, rnd) {
  const wrong = shuffle(wrongPool.filter((k) => !correct.includes(k)), rnd).slice(0, 3);
  return shuffle([pick(correct, rnd), ...wrong], rnd).map((k) => ({ k, label: tl(k), type: k }));
}

const QUESTIONS = [
  // ¿Qué es súper eficaz contra X?
  (rnd) => {
    const def = pick(keys, rnd);
    const good = keys.filter((a) => effectiveness(a, def) === 2);
    const opts = typeOptions(good, keys.filter((a) => effectiveness(a, def) <= 1), rnd);
    const answer = opts.find((o) => good.includes(o.k)).k;
    return {
      text: '¿Qué tipo es súper eficaz contra', target: [def], opts, answer,
      why: `${tl(answer)} le pega ×2 a ${tl(def)}. También: ${good.filter((k) => k !== answer).map(tl).join(', ') || 'ninguno más'}.`,
    };
  },
  // ¿Qué tipo resiste X?
  (rnd) => {
    let atk, res;
    do { atk = pick(keys, rnd); res = keys.filter((d) => effectiveness(atk, d) === 0.5); } while (!res.length);
    const opts = typeOptions(res, keys.filter((d) => effectiveness(atk, d) >= 1), rnd);
    const answer = opts.find((o) => res.includes(o.k)).k;
    return {
      text: '¿Qué tipo resiste los ataques de tipo', target: [atk], opts, answer,
      why: `${tl(answer)} recibe ×½ de ${tl(atk)}. También lo resisten: ${res.filter((k) => k !== answer).map(tl).join(', ') || 'nadie más'}.`,
    };
  },
  // ¿A quién no le afecta X? (solo tipos con inmunidad)
  (rnd) => {
    const withImm = keys.filter((a) => keys.some((d) => effectiveness(a, d) === 0));
    const atk = pick(withImm, rnd);
    const imm = keys.filter((d) => effectiveness(atk, d) === 0);
    const opts = typeOptions(imm, keys.filter((d) => effectiveness(atk, d) > 0), rnd);
    const answer = opts.find((o) => imm.includes(o.k)).k;
    return {
      text: '¿A qué tipo NO le afectan los ataques de tipo', target: [atk], opts, answer,
      why: `${tl(answer)} es inmune a ${tl(atk)} (×0).`,
    };
  },
  // ¿Cuánto le hace X a Y?
  (rnd) => {
    const atk = pick(keys, rnd);
    const def = pick(keys, rnd);
    return multQuestion(atk, [def], null, rnd);
  },
  // ¿Cuánto le hace X a un Pokémon real de dos tipos? (×4, ×¼…)
  (rnd, g) => {
    const dual = g ? g.pokemon.filter((p) => p.t.length === 2) : [];
    if (!dual.length) return null;
    const p = pick(dual, rnd);
    // más seguido cae algo interesante (no ×1)
    const atk = rnd() < 0.7 ? pick(keys.filter((a) => effectiveness(a, ...p.t) !== 1), rnd) : pick(keys, rnd);
    return multQuestion(atk, p.t, p, rnd);
  },
];

function multQuestion(atk, defs, mon, rnd) {
  const m = effectiveness(atk, ...defs);
  const pool = defs.length === 2 ? MULTS : [2, 1, 0.5, 0];
  const opts = shuffle([m, ...shuffle(pool.filter((x) => x !== m), rnd).slice(0, 3)], rnd)
    .map((x) => ({ k: String(x), label: `×${multLabel(x)}` }));
  const parts = defs.map((d) => `×${multLabel(effectiveness(atk, d))} a ${tl(d)}`).join(' y ');
  return {
    text: '¿Cuánto daño hace un ataque', atkType: atk, target: defs, mon, opts, answer: String(m),
    why: defs.length === 2 ? `${tl(atk)} hace ${parts}: en total ×${multLabel(m)}.` : `${tl(atk)} contra ${tl(defs[0])} = ×${multLabel(m)}.`,
  };
}

export function makeQuestion(g, rnd = Math.random) {
  for (;;) {
    const q = pick(QUESTIONS, rnd)(rnd, g);
    if (q) return q;
  }
}

// ---- Partidas guardadas en este dispositivo (un reto diario a medias no se pierde al recargar)
const low = (t) => (t || '').trim().toLowerCase();
const stateKey = (me, game, day) => `pl_mj:${low(me)}:${game}:${day}`;
export function loadState(me, game, day) {
  try { return JSON.parse(localStorage.getItem(stateKey(me, game, day))) || null; } catch { return null; }
}
export function saveState(me, game, day, state) {
  try { localStorage.setItem(stateKey(me, game, day), JSON.stringify(state)); } catch { /* sin espacio */ }
}
// Borra los retos diarios viejos (más de 3 días)
export function pruneStates(today) {
  try {
    const old = addDays(today, -3);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      const m = k?.match(/^pl_mj:.*:(\d{4}-\d{2}-\d{2})$/);
      if (m && m[1] < old) localStorage.removeItem(k);
    }
  } catch { /* nada */ }
}
// Récord de esta sesión de juego infinito que no se pudo subir (sin internet): se reintenta después
const PENDING = 'pl_mj_pending';
export const readPending = () => {
  try { return JSON.parse(localStorage.getItem(PENDING)) || []; } catch { return []; }
};
export const writePending = (list) => localStorage.setItem(PENDING, JSON.stringify(list));

// Filtro de generaciones del modo infinito (en este dispositivo)
const GEN_KEY = 'pl_mj_gens';
export const readGens = () => {
  try { const v = JSON.parse(localStorage.getItem(GEN_KEY)); return Array.isArray(v) && v.length ? v : []; } catch { return []; }
};
export const writeGens = (v) => localStorage.setItem(GEN_KEY, JSON.stringify(v));

// ---- Marcador
// Racha de días seguidos ganando un reto diario (si hoy aún no juega, cuenta desde ayer)
function dayStreak(days, today) {
  const won = new Set(days);
  let d = won.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (won.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function bestDayStreak(days) {
  const sorted = [...new Set(days)].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of sorted) {
    cur = prev && addDays(prev, 1) === d ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  return best;
}

// Quién ganó el duelo de un día en un reto: gana el que acertó; si los dos, el de menos intentos
export function duelWinner(a, b) {
  if (!a || !b) return null;
  if (a.won !== b.won) return a.won ? a.trainer : b.trainer;
  if (!a.won) return 'empate';
  if (a.attempts !== b.attempts) return a.attempts < b.attempts ? a.trainer : b.trainer;
  return 'empate';
}

export function scoreboard(results, trainers, today) {
  const per = {};
  for (const t of trainers) {
    const mine = results.filter((r) => low(r.trainer) === low(t.name));
    const daily = {};
    for (const k of DAILY_KEYS) {
      const rows = mine.filter((r) => r.game === k);
      const wonDays = rows.filter((r) => r.won).map((r) => r.day);
      daily[k] = {
        today: rows.find((r) => r.day === today) || null,
        played: rows.length, won: wonDays.length,
        streak: dayStreak(wonDays, today), best: bestDayStreak(wonDays),
        avg: wonDays.length ? rows.filter((r) => r.won).reduce((s, r) => s + r.attempts, 0) / wonDays.length : null,
      };
    }
    const endless = {};
    for (const k of ENDLESS_KEYS) {
      const rows = mine.filter((r) => r.game === k);
      endless[k] = { best: Math.max(0, ...rows.map((r) => r.score)), games: rows.length };
    }
    per[t.name] = { daily, endless, duels: 0 };
  }
  // Duelos diarios: cada reto de cada día que jugaron los dos
  const byDay = {};
  for (const r of results) if (r.day) ((byDay[`${r.game}:${r.day}`] ||= []).push(r));
  let ties = 0;
  for (const rows of Object.values(byDay)) {
    if (trainers.length < 2) break;
    const [a, b] = trainers.map((t) => rows.find((r) => low(r.trainer) === low(t.name)));
    const w = duelWinner(a, b);
    if (w === 'empate') ties++;
    else if (w) {
      const t = trainers.find((x) => low(x.name) === low(w));
      if (t) per[t.name].duels++;
    }
  }
  return { per, ties };
}
