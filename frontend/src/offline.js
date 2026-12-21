// Modo sin conexión:
// - Lecturas: cada GET exitoso se guarda en el dispositivo. Si ya hay copia se muestra al instante y
//   se actualiza por detrás (así no se espera a que despierte el servidor); sin conexión queda la copia.
// - Escrituras sin conexión (se guardan en una cola y se suben solas, en orden, al volver el internet):
//   · Bitácoras: crear, añadir/editar Pokémon, stats, muertes, evoluciones, borrar.
//   · Administrar: crear/editar lockes, ganarlos o perderlos, y su Hall de la Fama.
import { myName } from './session';

const CACHE = 'pl_cache:';
const QUEUE = 'pl_queue';
const IDMAP = 'pl_idmap'; // id temporal (creado sin conexión) → id real del servidor

export const SYNCED = 'pokelocke:synced'; // se subieron cambios o llegaron datos nuevos: las páginas recargan
const STATUS = 'pokelocke:status'; // cambió el estado (conexión / cola)

const low = (t) => (t || '').trim().toLowerCase();
const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const store = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento lleno: se sigue sin guardar */
  }
};

// ---------- Estado de conexión ----------
let online = typeof navigator === 'undefined' ? true : navigator.onLine;
let syncing = false;

const emit = () => window.dispatchEvent(new Event(STATUS));

export function setOnline(value) {
  if (online === value) return;
  online = value;
  emit();
  if (value) syncNow();
}

export function getStatus() {
  const mine = myQueue();
  return {
    online,
    syncing,
    pending: mine.filter((o) => !o.error).length,
    failed: mine.filter((o) => o.error),
  };
}

export function onStatus(fn) {
  window.addEventListener(STATUS, fn);
  return () => window.removeEventListener(STATUS, fn);
}

// Error "no hay conexión con el servidor" (red caída, servidor dormido o PokéAPI sin responder)
export function offlineError(message = 'Sin conexión con el servidor. Esto solo se puede hacer con internet.') {
  const e = new Error(message);
  e.offline = true;
  return e;
}

// ---------- Caché de lecturas ----------
export const readCache = (path) => load(CACHE + path, null);
export function writeCache(path, data) {
  const before = localStorage.getItem(CACHE + path);
  store(CACHE + path, data);
  return before !== JSON.stringify(data); // ¿cambió?
}

// Llegaron datos más nuevos que los que se mostraron: las páginas recargan (agrupado)
let freshTimer = null;
export function announceFresh() {
  clearTimeout(freshTimer);
  freshTimer = setTimeout(() => window.dispatchEvent(new Event(SYNCED)), 250);
}

// Tras guardar algo, por un rato se lee directo del servidor (para no mostrar la copia vieja)
let lastWrite = 0;
export const markWrite = () => { lastWrite = Date.now(); };
export const recentWrite = () => Date.now() - lastWrite < 15000;

// Cada ruta se revisa en el servidor como mucho cada 10 s
const checked = new Map();
export function shouldRevalidate(path) {
  const t = checked.get(path) || 0;
  if (Date.now() - t < 10000) return false;
  checked.set(path, Date.now());
  return true;
}

// ---------- Cola de cambios ----------
export const getQueue = () => load(QUEUE, []);
const saveQueue = (q) => {
  store(QUEUE, q);
  emit();
};
// Solo se suben los cambios del entrenador con sesión (cada quien con su token)
const myQueue = () => getQueue().filter((o) => low(o.trainer) === low(myName()));

const tmpId = () => `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const isTemp = (id) => String(id).startsWith('tmp-');
export const resolveId = (id) => (isTemp(id) ? load(IDMAP, {})[id] ?? id : id);

// Ids que lleva cada cambio, y cuál crea (si es nuevo, con id temporal tmp-…)
const REFS = ['lockeId', 'logId', 'pid', 'champId'];
const CREATES = { add: 'pid', 'log-create': 'logId', 'locke-create': 'lockeId', 'champ-add': 'champId' };
const LOCKE_KINDS = new Set(['locke-create', 'locke-update', 'locke-status', 'champ-add', 'champ-update', 'champ-delete']);
const refsOf = (o) => [...REFS.map((k) => o[k]), o.data?.locke_id].filter((x) => x != null);

// Bitácora (guardada en el dispositivo) donde está un Pokémon
function logOf(pid) {
  const add = getQueue().find((o) => o.kind === 'add' && o.pid === pid);
  if (add) return add.logId;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!/^pl_cache:\/scores\/logs\/\d+$/.test(key)) continue;
    const log = load(key, null);
    if (log?.pokemon?.some((p) => p.id === pid)) return log.id;
  }
  return null;
}

const score = (p) => p.kills + p.assists * 0.5 + p.mvps * 3;

// Nombres y colores de tipos / naturaleza para lo que aún no viene del servidor
function decorate(p) {
  const types = readCache('/catalogs/pokemon-types') || [];
  const natures = readCache('/catalogs/natures') || [];
  const t1 = types.find((t) => t.id === Number(p.type1_id));
  const t2 = types.find((t) => t.id === Number(p.type2_id));
  const n = natures.find((x) => x.id === Number(p.nature_id));
  return {
    ...p,
    type1: t1?.name ?? null, type1_color: t1?.color ?? null,
    type2: t2?.name ?? null, type2_color: t2?.color ?? null,
    ...(p.nature_id !== undefined ? {
      nature: n?.name ?? null, increased_stat: n?.increased_stat ?? null, decreased_stat: n?.decreased_stat ?? null,
    } : {}),
  };
}

// ---- Lockes y Hall de la Fama ----
function lockeRow(o) {
  const lt = (readCache('/catalogs/locke-types') || []).find((t) => t.id === Number(o.data.locke_type_id));
  const { new_series: _ns, ...d } = o.data;
  return {
    id: o.lockeId, ...d, status: d.status || 'en_curso', difficulty: d.difficulty || 'Estándar',
    locke_type: lt?.name ?? null, max_logs: lt?.max_logs ?? 1, created_at: o.at,
    series: null, series2: null, champions: [], _pending: true,
  };
}

// Aplica los cambios pendientes de lockes / campeones a una lista de lockes
export function overlayLockes(list, { typeId = null } = {}) {
  const ops = getQueue().filter((o) => LOCKE_KINDS.has(o.kind));
  if (!ops.length || !Array.isArray(list)) return list;
  let out = list.map((l) => ({ ...l }));
  for (const o of ops) {
    if (o.kind === 'locke-create') {
      if (!typeId || Number(o.data.locke_type_id) === Number(typeId)) out.unshift(lockeRow(o));
      continue;
    }
    const i = out.findIndex((l) => l.id === o.lockeId);
    if (i < 0) continue;
    const l = out[i];
    const champs = l.champions;
    if (o.kind === 'locke-update') {
      const { new_series: _ns, ...d } = o.data;
      out[i] = { ...l, ...d, _pending: true };
    } else if (o.kind === 'locke-status') {
      out[i] = { ...l, status: o.data.status, _pending: true };
    } else if (champs && o.kind === 'champ-add') {
      const trainer = o.data.trainer || o.trainer;
      const used = new Set(champs.filter((c) => low(c.trainer) === low(trainer)).map((c) => c.position));
      const position = o.data.position || [1, 2, 3, 4, 5, 6].find((n) => !used.has(n)) || null;
      out[i] = { ...l, champions: [...champs, decorate({ ...o.data, id: o.champId, locke_id: l.id, trainer, position, _pending: true })] };
    } else if (champs && o.kind === 'champ-update') {
      out[i] = { ...l, champions: champs.map((c) => (c.id === o.champId ? decorate({ ...c, ...o.data, _pending: true }) : c)) };
    } else if (champs && o.kind === 'champ-delete') {
      out[i] = { ...l, champions: champs.filter((c) => c.id !== o.champId) };
    }
  }
  return out.map((l) => (l.champions
    ? { ...l, champions: [...l.champions].sort((a, b) => (a.position ?? 9) - (b.position ?? 9)) }
    : l));
}

// Un locke (puede ser uno creado sin conexión)
export function overlayLocke(locke, id) {
  if (locke) return overlayLockes([locke])[0];
  const created = overlayLockes([]).find((l) => l.id === id);
  return created || null;
}

// Lockes que conoce el dispositivo (para nombres en bitácoras nuevas)
function knownLockes() {
  return overlayLockes(readCache('/lockes/full') || readCache('/lockes') || []);
}

// ---- Bitácoras ----
function logRow(o) {
  const l = knownLockes().find((x) => x.id === o.lockeId) || {};
  return {
    id: o.logId, locke_id: o.lockeId, trainer: o.trainer, created_at: o.at,
    name: (o.data.name || '').trim() || (l.trainer2 ? `${l.name} (${o.trainer})` : l.name) || 'Bitácora',
    locke_name: l.name, locke_trainer: l.trainer, trainer2: l.trainer2 ?? null,
    locke_status: l.status || 'en_curso', series_id: l.series_id ?? null, start_lives: l.start_lives ?? null,
    total: 0, dead: 0, series: null, _pending: true,
  };
}

// Bitácora base (la guardada, o una nueva creada sin conexión) para aplicarle cambios
function baseLog(logId) {
  const cached = readCache(`/scores/logs/${logId}`);
  if (cached) return cached;
  const created = getQueue().find((o) => o.kind === 'log-create' && o.logId === logId);
  return created ? { ...logRow(created), pokemon: [] } : null;
}
export const getBaseLog = baseLog;

// Aplica los cambios pendientes encima de una bitácora (con sus Pokémon)
export function overlayLog(log) {
  if (!log?.pokemon) return log;
  const q = getQueue();
  const status = q.filter((o) => o.kind === 'locke-status' && o.lockeId === log.locke_id).pop();
  if (status) log = { ...log, locke_status: status.data.status };
  const ops = q.filter((o) => o.logId === log.id && o.kind !== 'log-create');
  if (!ops.length) return log;

  let pokemon = log.pokemon.map((p) => ({ ...p }));
  for (const o of ops) {
    const i = pokemon.findIndex((p) => p.id === o.pid);
    const p = pokemon[i];
    const d = o.data || {};
    if (o.kind === 'add') {
      pokemon.push(decorate({
        id: o.pid, log_id: log.id, is_dead: false, died_at: null,
        ...d, kills: Number(d.kills) || 0, assists: Number(d.assists) || 0, mvps: Number(d.mvps) || 0,
        _pending: true,
      }));
      continue;
    }
    if (!p) continue;
    if (o.kind === 'update' || o.kind === 'evolve') {
      // Lo que se completará con PokéAPI (vacío por ahora) conserva lo anterior mientras tanto
      const patch = d._fill ? Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)) : d;
      pokemon[i] = decorate({ ...p, ...patch, _pending: true });
    } else if (o.kind === 'stat' && !p.is_dead) {
      pokemon[i] = { ...p, [d.field]: Math.max(0, p[d.field] + d.delta), _pending: true };
    } else if (o.kind === 'dead') {
      pokemon[i] = { ...p, is_dead: d.is_dead, died_at: d.is_dead ? o.at : null, death_cause: d.is_dead ? d.death_cause || null : null, _pending: true };
    } else if (o.kind === 'delete') {
      pokemon = pokemon.filter((x) => x.id !== o.pid);
    }
  }
  return { ...log, pokemon: pokemon.map((p) => ({ ...p, score: score(p) })) };
}

// Bitácoras nuevas, conteos (vivos / muertos) y lockes cerrados sin conexión
export function overlayLogs(logs) {
  const q = getQueue();
  if (!q.length || !Array.isArray(logs)) return logs;
  const created = q.filter((o) => o.kind === 'log-create').map(logRow);
  return [...created, ...logs].map((row) => {
    const status = q.filter((o) => o.kind === 'locke-status' && o.lockeId === row.locke_id).pop();
    const l = status ? { ...row, locke_status: status.data.status } : row;
    if (!q.some((o) => o.logId === l.id && o.kind !== 'log-create')) return l;
    const detail = baseLog(l.id);
    if (!detail) return l;
    const d = overlayLog(detail);
    return { ...l, total: d.pokemon.length, dead: d.pokemon.filter((p) => p.is_dead).length };
  });
}

const STAT_NAMES = { kills: 'kills', assists: 'asistencias', mvps: 'MVP' };
const STATUS_NAMES = { ganado: 'GANADO', perdido: 'PERDIDO', en_curso: 'en curso' };
function describe(kind, n, d) {
  switch (kind) {
    case 'add': return `Añadir a ${n} (${d.species})`;
    case 'update': return `Editar la ficha de ${n}`;
    case 'stat': return `${d.delta > 0 ? '+' : ''}${d.delta} ${STAT_NAMES[d.field]} a ${n}`;
    case 'dead': return d.is_dead ? `${n} murió` : `Revivir a ${n}`;
    case 'evolve': return `Evolucionar a ${n} en ${d.species}`;
    case 'delete': return `Eliminar a ${n}`;
    case 'log-create': return `Crear la bitácora de ${n}`;
    case 'locke-create': return `Crear el locke ${n}`;
    case 'locke-update': return `Editar el locke ${n}`;
    case 'locke-status': return `Marcar ${n} como ${STATUS_NAMES[d.status] || d.status}`;
    case 'champ-add': return `Añadir a ${n} (${d.species}) al Hall de la Fama`;
    case 'champ-update': return `Editar a ${n} del Hall de la Fama`;
    case 'champ-delete': return `Quitar a ${n} del Hall de la Fama`;
    default: return n;
  }
}

// Nombre para mostrar en la lista de pendientes / errores
function nameFor(op) {
  if (LOCKE_KINDS.has(op.kind) && !op.kind.startsWith('champ')) {
    if (op.data?.name) return op.data.name;
    return knownLockes().find((l) => l.id === op.lockeId)?.name || 'locke';
  }
  if (op.kind.startsWith('champ')) {
    if (op.data?.nickname) return op.data.nickname;
    const l = knownLockes().find((x) => x.id === op.lockeId);
    return l?.champions?.find((c) => c.id === op.champId)?.nickname || 'campeón';
  }
  if (op.kind === 'log-create') return knownLockes().find((l) => l.id === op.lockeId)?.name || 'locke';
  const log = op.logId != null && baseLog(op.logId);
  const before = log && overlayLog(log).pokemon.find((p) => p.id === op.pid);
  return before?.nickname || op.data?.nickname || 'Pokémon';
}

/**
 * Cualquier cambio que funciona sin conexión: se manda directo si hay conexión y no hay nada en cola;
 * si no, se guarda en la cola y se devuelve cómo quedaría.
 *   op: { kind, lockeId?, logId?, pid?, champId?, data }   send(op con ids reales) → promesa del request
 */
export async function write(op, send) {
  const o = { ...op };
  for (const k of REFS) if (o[k] != null) o[k] = resolveId(o[k]);
  if (o.data?.locke_id != null) o.data = { ...o.data, locke_id: resolveId(o.data.locke_id) };
  const queued = myQueue().some((x) => !x.error);

  // (si el navegador ya sabe que no hay red, ni se intenta)
  const tried = online && navigator.onLine && !queued && !refsOf(o).some(isTemp);
  if (tried) {
    try {
      const res = await send(o);
      markWrite();
      return res;
    } catch (e) {
      if (!e.offline) throw e;
      setOnline(false);
    }
  }

  const pokemonKind = !LOCKE_KINDS.has(o.kind) && o.kind !== 'log-create';
  if (pokemonKind) {
    o.logId = o.logId ?? logOf(o.pid);
    if (o.logId == null || !baseLog(o.logId))
      throw offlineError('Sin conexión y esta bitácora no está guardada en el dispositivo.');
  }
  if (o.kind === 'log-create') o.lockeId = o.data.locke_id;
  if (o.data?.new_series)
    throw offlineError('Crear una serie nueva necesita internet. Sin conexión elige una serie que ya exista.');
  if (CREATES[o.kind]) o[CREATES[o.kind]] = tmpId();

  const entry = {
    qid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    trainer: myName(),
    at: new Date().toISOString(),
    kind: o.kind,
    ...Object.fromEntries(REFS.filter((k) => o[k] != null).map((k) => [k, o[k]])),
    data: o.data || null,
    // se intentó mandar y falló: pudo llegar al servidor aunque no llegó la respuesta
    ...(tried ? { tried: true } : {}),
  };
  entry.name = nameFor(entry);
  entry.desc = describe(entry.kind, entry.name, entry.data);
  saveQueue([...getQueue(), entry]);
  syncSoon();

  if (pokemonKind) return overlayLog(baseLog(entry.logId)).pokemon.find((p) => p.id === entry.pid) || null;
  if (o.kind === 'log-create') return logRow(entry);
  const created = CREATES[o.kind] ? entry[CREATES[o.kind]] : null;
  return { ...(o.data || {}), id: created ?? entry.champId ?? entry.lockeId, _pending: true };
}

// ---------- Sincronización ----------
let sender = null; // (op) → promesa; lo define api.js
export const setSender = (fn) => { sender = fn; };

let timer = null;
const syncSoon = () => {
  clearTimeout(timer);
  timer = setTimeout(syncNow, 300);
};

function updateQueue(fn) {
  saveQueue(fn(getQueue()));
}

// Cambia un id temporal por el real en todo lo que queda en la cola
function remap(ops, tmp, real) {
  return ops.map((o) => {
    let x = o;
    for (const k of REFS) if (x[k] === tmp) x = { ...x, [k]: real };
    if (x.data?.locke_id === tmp) x = { ...x, data: { ...x.data, locke_id: real } };
    return x;
  });
}

export async function syncNow() {
  if (syncing || !sender || !myName()) return;
  if (!myQueue().some((o) => !o.error)) return;
  syncing = true;
  emit();
  let done = 0;
  try {
    for (;;) {
      // En orden estricto: si un cambio falló, lo que sigue espera a que se corrija o se descarte
      // (p. ej. no se cierra un locke antes de que suban sus Pokémon)
      const op = myQueue()[0];
      if (!op || op.error) break;
      if (!op.tried) updateQueue((all) => all.map((o) => (o.qid === op.qid ? { ...o, tried: true } : o)));
      try {
        const res = await sender(op);
        markWrite();
        updateQueue((all) => {
          let rest = all.filter((o) => o.qid !== op.qid);
          const field = CREATES[op.kind];
          if (field && res?.id != null) {
            store(IDMAP, { ...load(IDMAP, {}), [op[field]]: res.id });
            rest = remap(rest, op[field], res.id);
          }
          return rest;
        });
        done++;
        if (!online) { online = true; emit(); }
      } catch (e) {
        if (e.offline) {
          if (online) { online = false; emit(); }
          break;
        }
        updateQueue((all) => all.map((o) => (o.qid === op.qid ? { ...o, error: e.message } : o)));
      }
    }
  } finally {
    syncing = false;
    emit();
  }
  if (done) window.dispatchEvent(new Event(SYNCED));
}

// Reintentar un cambio que falló (opcionalmente con otra especie)
export function retryOp(qid, patch) {
  updateQueue((all) => all.map((o) => {
    if (o.qid !== qid) return o;
    const data = patch ? { ...o.data, ...patch } : o.data;
    return { ...o, data, error: null, desc: describe(o.kind, o.name, data) };
  }));
  syncNow();
}

// Descartar un cambio (y lo que dependa de él si creaba algo nuevo)
export function discardOp(qid) {
  updateQueue((all) => {
    const op = all.find((o) => o.qid === qid);
    if (!op) return all;
    const created = CREATES[op.kind] && op[CREATES[op.kind]];
    // lo que dependía de lo descartado (en cadena: locke → bitácora → Pokémon)
    const gone = new Set(created ? [created] : []);
    let rest = all.filter((o) => o.qid !== qid);
    let changed = true;
    while (changed) {
      changed = false;
      rest = rest.filter((o) => {
        if (!refsOf(o).some((id) => gone.has(id))) return true;
        const c = CREATES[o.kind] && o[CREATES[o.kind]];
        if (c && !gone.has(c)) { gone.add(c); changed = true; }
        return false;
      });
    }
    return rest;
  });
  window.dispatchEvent(new Event(SYNCED));
}

// Escucha la conexión y reintenta cada 30 s mientras haya pendientes (p. ej. servidor dormido)
export function startOfflineSync() {
  window.addEventListener('online', () => setOnline(true));
  window.addEventListener('offline', () => setOnline(false));
  setInterval(() => {
    if (navigator.onLine) syncNow();
  }, 30000);
  syncNow();
}
