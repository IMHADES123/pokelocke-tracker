// Cálculos de la sección Estadísticas (todo se agrupa en el navegador con los datos de /api/stats)
import { passes } from './components/OwnerFilter';

export const low = (s) => (s || '').trim().toLowerCase();
export const cap = (s) => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);

export const STATUS = {
  ganado: { label: 'Ganados', color: '#22c55e' },
  perdido: { label: 'Perdidos', color: '#ef4444' },
  en_curso: { label: 'En curso', color: '#eab308' },
};

// Tasa de victoria = ganados / terminados (null si aún no termina ninguno)
export const winRate = (g, p) => (g + p ? g / (g + p) : null);
export const pct = (r) => (r === null || r === undefined ? '—' : `${Math.round(r * 100)}%`);

export const lockeOf = (l, filter) => passes(filter, l.trainer, l.trainer2);

// Resumen: jugados, ganados, perdidos, en curso, tasa y racha actual
export function summary(lockes) {
  const c = { total: lockes.length, ganado: 0, perdido: 0, en_curso: 0 };
  lockes.forEach((l) => { c[l.status] = (c[l.status] || 0) + 1; });
  // Racha: lockes terminados del más reciente al más antiguo (por fecha de inicio)
  const done = lockes.filter((l) => l.status !== 'en_curso')
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
  let streak = null;
  for (const l of done) {
    if (!streak) streak = { status: l.status, n: 1 };
    else if (l.status === streak.status) streak.n++;
    else break;
  }
  return { ...c, rate: winRate(c.ganado, c.perdido), streak };
}

// Agrupa lockes por una clave (tipo, juego…) con ganados/perdidos/en curso y su tasa
export function groupLockes(lockes, keyFn) {
  const m = new Map();
  lockes.forEach((l) => {
    const k = keyFn(l) || 'Sin dato';
    if (!m.has(k)) m.set(k, { key: k, ganado: 0, perdido: 0, en_curso: 0, total: 0 });
    const g = m.get(k);
    g[l.status]++;
    g.total++;
  });
  return [...m.values()]
    .map((g) => ({ ...g, rate: winRate(g.ganado, g.perdido) }))
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}

// Cuenta por clave; cada elemento puede traer varias claves (p. ej. sus dos tipos)
export function countBy(items, keysFn) {
  const m = new Map();
  items.forEach((x) => {
    for (const k of [keysFn(x)].flat()) {
      if (!k) continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
  });
  return m;
}

// Pokémon de bitácora agrupados como en Leyendas: entrenador + línea evolutiva + apodo
export function byIdentity(rows) {
  const m = new Map();
  rows.forEach((p) => {
    const k = `${low(p.trainer)}|${p.evo_line}|${low(p.nickname)}`;
    if (!m.has(k)) m.set(k, { key: k, nickname: p.nickname.trim(), trainer: p.trainer, evo_line: p.evo_line, rows: [] });
    m.get(k).rows.push(p);
  });
  return [...m.values()].map((g) => {
    const last = g.rows[g.rows.length - 1];
    return {
      ...g,
      species: last.species,
      image: last.image_url,
      runs: g.rows.length,
      deaths: g.rows.filter((r) => r.is_dead).length,
      score: g.rows.reduce((a, r) => a + r.score, 0),
    };
  });
}

// Pokémon por especie: registros, muertes, supervivencia
export function bySpecies(rows) {
  const m = new Map();
  rows.forEach((p) => {
    const k = low(p.species);
    if (!m.has(k)) m.set(k, { key: k, species: cap(p.species), image: p.image_url, total: 0, dead: 0, color: p.type1_color });
    const g = m.get(k);
    g.total++;
    if (p.is_dead) g.dead++;
    if (p.image_url) g.image = p.image_url;
  });
  return [...m.values()].map((g) => ({ ...g, alive: g.total - g.dead, survival: (g.total - g.dead) / g.total }));
}

// Supervivencia por tipo elemental (cada Pokémon cuenta en sus dos tipos)
export function byElement(rows) {
  const m = new Map();
  rows.forEach((p) => {
    [[p.type1, p.type1_color], [p.type2, p.type2_color]].forEach(([name, color]) => {
      if (!name) return;
      if (!m.has(name)) m.set(name, { key: name, color, total: 0, dead: 0 });
      const g = m.get(name);
      g.total++;
      if (p.is_dead) g.dead++;
    });
  });
  return [...m.values()].map((g) => ({ ...g, survival: (g.total - g.dead) / g.total }));
}

// Combates al mejor de 3: victorias, 2-0 y peleas ganadas por entrenador
export function duelTable(battles, lockesById) {
  const t = new Map();
  const row = (name) => {
    const k = low(name);
    if (!t.has(k)) t.set(k, { name, wins: 0, sweeps: 0, rounds: 0, survivors: 0, played: 0 });
    return t.get(k);
  };
  battles.forEach((b) => {
    const l = lockesById.get(b.locke_id);
    if (!l) return;
    [l.trainer, l.trainer2].filter(Boolean).forEach((n) => row(n).played++);
    const w = row(b.winner);
    w.wins++;
    if (b.loser_rounds === 0) w.sweeps++;
    (b.rounds || []).forEach((r) => {
      const rw = row(r.winner);
      rw.rounds++;
      rw.survivors += Number(r.survivors) || 0;
    });
  });
  return [...t.values()].sort((a, b) => b.wins - a.wins || b.sweeps - a.sweeps || b.survivors - a.survivors);
}
