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

// ---------- Por entrenador ----------

const sum = (rows, f) => rows.reduce((a, r) => a + (Number(r[f]) || 0), 0);
const mine = (rows, name, field = 'trainer') => rows.filter((r) => low(r[field]) === low(name));

// Muertes de un entrenador en cada locke: Map(locke_id → muertes)
export function deathsByLocke(pokemon) {
  const m = new Map();
  pokemon.forEach((p) => { if (p.is_dead) m.set(p.locke_id, (m.get(p.locke_id) || 0) + 1); });
  return m;
}

// Racha de combates de un entrenador (los más recientes primero)
function duelStreak(battles, name) {
  let streak = null;
  for (const b of [...battles].sort((a, c) => c.id - a.id)) {
    const won = low(b.winner) === low(name);
    if (!streak) streak = { won, n: 1 };
    else if (won === streak.won) streak.n++;
    else break;
  }
  return streak;
}

// Remontada: perdió la primera pelea del combate y ganó las otras dos
export const isComeback = (b) => b.loser_rounds === 1 && (b.rounds || []).length >= 3
  && low(b.rounds[0]?.winner) !== low(b.winner);

// Mejor racha de victorias seguidas en lockes terminados (por fecha de inicio)
function bestWinStreak(lockes) {
  let best = 0;
  let cur = 0;
  [...lockes].filter((l) => l.status !== 'en_curso')
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id)
    .forEach((l) => { cur = l.status === 'ganado' ? cur + 1 : 0; best = Math.max(best, cur); });
  return best;
}

// Todo lo de un entrenador en un solo objeto (tarjeta, versus y logros)
export function trainerProfile(name, data, legends) {
  const lockes = data.lockes.filter((l) => lockeOf(l, name));
  const ids = new Set(lockes.map((l) => l.id));
  const pokemon = mine(data.pokemon, name);
  const champions = mine(data.champions, name);
  const battles = data.battles.filter((b) => ids.has(b.locke_id));
  const myBattles = battles.filter((b) => {
    const l = data.lockes.find((x) => x.id === b.locke_id);
    return l && [l.trainer, l.trainer2].some((t) => low(t) === low(name));
  });
  const deaths = deathsByLocke(pokemon);
  const r = summary(lockes);
  const best = byIdentity(pokemon).sort((a, b) => b.score - a.score)[0] || null;
  const perfect = lockes.filter((l) => l.status === 'ganado' && !deaths.get(l.id)).length;
  const fullHalls = new Set(
    [...countBy(champions, (c) => String(c.locke_id))].filter(([, n]) => n >= 6).map(([k]) => k),
  ).size;
  const myLegends = legends.filter((l) => low(l.trainer) === low(name));
  return {
    name, lockes, pokemon, champions, summary: r,
    kills: sum(pokemon, 'kills'), assists: sum(pokemon, 'assists'), mvps: sum(pokemon, 'mvps'),
    score: sum(pokemon, 'score'),
    shinies: pokemon.filter((p) => p.shiny).length + champions.filter((c) => c.shiny).length,
    shinyLog: pokemon.filter((p) => p.shiny).length,
    deaths: pokemon.filter((p) => p.is_dead).length,
    captured: pokemon.length,
    champs: champions.length,
    legends: myLegends.length,
    topLegend: myLegends.reduce((a, l) => Math.max(a, l.total), 0),
    best, perfect, fullHalls, bestStreak: bestWinStreak(lockes),
    duelPlayed: myBattles.length,
    duelWins: myBattles.filter((b) => low(b.winner) === low(name)).length,
    sweeps: myBattles.filter((b) => low(b.winner) === low(name) && b.loser_rounds === 0).length,
    comebacks: myBattles.filter((b) => low(b.winner) === low(name) && isComeback(b)).length,
    duelStreak: duelStreak(myBattles, name),
  };
}

// Métricas del versus: higher = gana el número mayor (en muertes gana el menor)
export const VERSUS = [
  { key: 'won', label: 'Lockes ganados', icon: '🏆', get: (p) => p.summary.ganado },
  { key: 'rate', label: '% de victoria', icon: '🎯', get: (p) => p.summary.rate ?? 0, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'kills', label: 'Kills', icon: '⚔️', get: (p) => p.kills },
  { key: 'mvps', label: 'MVP', icon: '⭐', get: (p) => p.mvps },
  { key: 'assists', label: 'Asistencias', icon: '🤝', get: (p) => p.assists },
  { key: 'shinies', label: 'Shinys', icon: '✨', get: (p) => p.shinies },
  { key: 'champs', label: 'Campeones', icon: '🎖️', get: (p) => p.champs },
  { key: 'legends', label: 'Leyendas', icon: '👑', get: (p) => p.legends },
  { key: 'deathRate', label: 'Muertes por locke', icon: '💀', lower: true,
    get: (p) => (p.lockes.length ? p.deaths / p.lockes.length : 0), fmt: (v) => v.toFixed(1) },
];

// ---------- Línea de tiempo ----------

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Lockes por mes de inicio (los últimos 12 meses con datos)
export function timeline(lockes) {
  const m = new Map();
  lockes.forEach((l) => {
    const d = new Date(l.created_at);
    if (Number.isNaN(d.getTime())) return;
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!m.has(k)) m.set(k, { key: k, label: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, ganado: 0, perdido: 0, en_curso: 0, total: 0 });
    const g = m.get(k);
    g[l.status]++;
    g.total++;
  });
  return [...m.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-12);
}

// ---------- Muertes ----------

export const DEATH_BUCKETS = [
  { key: 'w1', label: 'Primera semana', max: 7, color: '#ef4444' },
  { key: 'm1', label: '1 a 4 semanas', max: 30, color: '#f97316' },
  { key: 'm3', label: '1 a 3 meses', max: 90, color: '#eab308' },
  { key: 'late', label: 'Más de 3 meses', max: Infinity, color: '#a855f7' },
];

// Cuántos días después de empezar el locke murió cada Pokémon, en grupos
export function deathTiming(pokemon, lockesById) {
  const counts = DEATH_BUCKETS.map((b) => ({ ...b, value: 0 }));
  let known = 0;
  let days = 0;
  pokemon.forEach((p) => {
    const l = lockesById.get(p.locke_id);
    if (!p.is_dead || !p.died_at || !l?.created_at) return;
    const d = Math.max(0, (new Date(p.died_at) - new Date(l.created_at)) / 86400000);
    if (Number.isNaN(d)) return;
    known++;
    days += d;
    counts.find((b) => d < b.max).value++;
  });
  return { counts, known, avg: known ? days / known : null };
}

// Lockes terminados con sus muertes (del entrenador de cada bitácora)
export function lockeDeathList(lockes, pokemon) {
  const deaths = deathsByLocke(pokemon);
  const caught = countBy(pokemon, (p) => String(p.locke_id));
  return lockes.filter((l) => l.status !== 'en_curso' && caught.get(String(l.id)))
    .map((l) => ({ l, deaths: deaths.get(l.id) || 0, caught: caught.get(String(l.id)) }));
}

// Vidas que sobraron en lockes con vidas propias (Hardlocke, Randomlocke, Duallocke)
export function livesLeft(lockes, pokemon, name) {
  return lockes.filter((l) => Number(l.start_lives) > 0 && !l.series_id && l.status !== 'en_curso')
    .map((l) => {
      const d = pokemon.filter((p) => p.locke_id === l.id && p.is_dead && low(p.trainer) === low(name)).length;
      return { l, start: Number(l.start_lives), left: Math.max(0, Number(l.start_lives) - d) };
    });
}

// ---------- Logros ----------

export const ACHIEVEMENTS = [
  { key: 'first', icon: '🥇', name: 'Primera victoria', desc: 'Gana tu primer locke', goal: 1, get: (p) => p.summary.ganado },
  { key: 'vet', icon: '🎮', name: 'Veterano', desc: 'Juega 10 lockes', goal: 10, get: (p) => p.lockes.length },
  { key: 'streak', icon: '🔥', name: 'Imparable', desc: 'Gana 3 lockes seguidos', goal: 3, get: (p) => p.bestStreak },
  { key: 'perfect', icon: '😇', name: 'Locke perfecto', desc: 'Gana un locke sin muertes', goal: 1, get: (p) => p.perfect },
  { key: 'shiny1', icon: '✨', name: 'Cazador shiny', desc: 'Consigue tu primer shiny', goal: 1, get: (p) => p.shinies },
  { key: 'shiny5', icon: '🌟', name: 'Coleccionista shiny', desc: 'Consigue 5 shinys', goal: 5, get: (p) => p.shinies },
  { key: 'kills', icon: '⚔️', name: 'Asesino serial', desc: 'Llega a 100 kills', goal: 100, get: (p) => p.kills },
  { key: 'mvp', icon: '⭐', name: 'MVP estrella', desc: 'Llega a 25 MVP', goal: 25, get: (p) => p.mvps },
  { key: 'hall', icon: '🏆', name: 'Equipo completo', desc: 'Llena un Hall de la Fama con 6', goal: 1, get: (p) => p.fullHalls },
  { key: 'legend', icon: '👑', name: 'Nace una leyenda', desc: 'Ten tu primera leyenda', goal: 1, get: (p) => p.legends },
  { key: 'ultra', icon: '💎', name: 'Ultra leyenda', desc: 'Una leyenda con 301 puntos', goal: 301, get: (p) => p.topLegend },
  { key: 'duel', icon: '🤺', name: 'Rey del Duallocke', desc: 'Gana 10 combates al mejor de 3', goal: 10, get: (p) => p.duelWins },
  { key: 'sweep', icon: '🧹', name: 'Barrida', desc: 'Gana 5 combates 2-0', goal: 5, get: (p) => p.sweeps },
  { key: 'comeback', icon: '🔄', name: 'Remontada', desc: 'Gana un combate tras perder la primera pelea', goal: 1, get: (p) => p.comebacks },
];
