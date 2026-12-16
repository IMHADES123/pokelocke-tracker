// Modo sin conexión:
// - Lecturas: cada GET exitoso se guarda en el dispositivo; sin conexión se muestra lo último guardado.
// - Escrituras de bitácora (añadir/editar Pokémon, stats, muertes, evoluciones, borrar): si no hay
//   conexión se guardan en una cola y se suben solas, en orden, cuando vuelve el internet.
import { myName } from './session';

const CACHE = 'pl_cache:';
const QUEUE = 'pl_queue';
const IDMAP = 'pl_idmap'; // id temporal (creado sin conexión) → id real del servidor

export const SYNCED = 'pokelocke:synced'; // se subieron cambios: las páginas recargan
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
  const stuck = new Set(mine.filter((o) => o.error && o.kind === 'add').map((o) => o.pid));
  return {
    online,
    syncing,
    // lo que depende de un Pokémon nuevo con error no cuenta: se sube cuando se corrija
    pending: mine.filter((o) => !o.error && !stuck.has(o.pid)).length,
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
export const writeCache = (path, data) => store(CACHE + path, data);

// ---------- Cola de cambios ----------
export const getQueue = () => load(QUEUE, []);
const saveQueue = (q) => {
  store(QUEUE, q);
  emit();
};
// Solo se suben los cambios del entrenador con sesión (cada quien con su token)
const myQueue = () => getQueue().filter((o) => low(o.trainer) === low(myName()));

export const isTemp = (id) => String(id).startsWith('tmp-');
export const resolveId = (id) => (isTemp(id) ? load(IDMAP, {})[id] ?? id : id);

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

// Aplica los cambios pendientes encima de una bitácora (con sus Pokémon)
export function overlayLog(log) {
  if (!log?.pokemon) return log;
  const ops = getQueue().filter((o) => o.logId === log.id);
  if (!ops.length) return log;

  const types = readCache('/catalogs/pokemon-types') || [];
  const withTypes = (p) => {
    const t1 = types.find((t) => t.id === Number(p.type1_id));
    const t2 = types.find((t) => t.id === Number(p.type2_id));
    return {
      ...p,
      type1: t1?.name ?? null, type1_color: t1?.color ?? null,
      type2: t2?.name ?? null, type2_color: t2?.color ?? null,
    };
  };

  let pokemon = log.pokemon.map((p) => ({ ...p }));
  for (const o of ops) {
    const i = pokemon.findIndex((p) => p.id === o.pid);
    const p = pokemon[i];
    const d = o.data || {};
    if (o.kind === 'add') {
      pokemon.push(withTypes({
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
      pokemon[i] = withTypes({ ...p, ...patch, _pending: true });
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

// Ajusta los conteos (vivos / muertos) de la lista de bitácoras
export function overlayLogs(logs) {
  const q = getQueue();
  if (!q.length || !Array.isArray(logs)) return logs;
  return logs.map((l) => {
    if (!q.some((o) => o.logId === l.id)) return l;
    const detail = readCache(`/scores/logs/${l.id}`);
    if (!detail) return l;
    const d = overlayLog(detail);
    return { ...l, total: d.pokemon.length, dead: d.pokemon.filter((p) => p.is_dead).length };
  });
}

const STAT_NAMES = { kills: 'kills', assists: 'asistencias', mvps: 'MVP' };
function describe(kind, n, d) {
  switch (kind) {
    case 'add': return `Añadir a ${n} (${d.species})`;
    case 'update': return `Editar la ficha de ${n}`;
    case 'stat': return `${d.delta > 0 ? '+' : ''}${d.delta} ${STAT_NAMES[d.field]} a ${n}`;
    case 'dead': return d.is_dead ? `${n} murió` : `Revivir a ${n}`;
    case 'evolve': return `Evolucionar a ${n} en ${d.species}`;
    case 'delete': return `Eliminar a ${n}`;
    default: return n;
  }
}

/**
 * Cambio de bitácora: se manda directo si hay conexión y no hay nada en cola;
 * si no, se guarda en la cola y se devuelve el Pokémon como quedaría.
 *   op: { kind, pid?, logId?, data }   send(pid) → promesa del request real
 */
export async function write(op, send) {
  const pid = op.kind === 'add' ? null : resolveId(op.pid);
  const queued = myQueue().some((o) => !o.error);

  if (online && !queued && !isTemp(pid ?? '')) {
    try {
      return await send(pid);
    } catch (e) {
      if (!e.offline) throw e;
      setOnline(false);
    }
  }

  const logId = op.logId ?? logOf(pid);
  const cached = logId != null && readCache(`/scores/logs/${logId}`);
  if (!cached) throw offlineError('Sin conexión y esta bitácora no está guardada en el dispositivo.');

  const before = overlayLog(cached).pokemon.find((p) => p.id === pid);
  const entry = {
    qid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    trainer: myName(),
    at: new Date().toISOString(),
    kind: op.kind,
    logId,
    pid: op.kind === 'add' ? `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : pid,
    data: op.data || null,
  };
  entry.name = before?.nickname || entry.data?.nickname || 'Pokémon';
  entry.desc = describe(entry.kind, entry.name, entry.data);
  saveQueue([...getQueue(), entry]);
  syncSoon();

  return overlayLog(cached).pokemon.find((p) => p.id === entry.pid) || null;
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

export async function syncNow() {
  if (syncing || !sender || !myName()) return;
  if (!myQueue().some((o) => !o.error)) return;
  syncing = true;
  emit();
  let done = 0;
  try {
    for (;;) {
      const q = myQueue();
      // Lo que depende de un Pokémon nuevo que no se pudo guardar, espera a que se corrija
      const stuck = new Set(q.filter((o) => o.error && o.kind === 'add').map((o) => o.pid));
      const op = q.find((o) => !o.error && !stuck.has(o.pid));
      if (!op) break;
      try {
        const res = await sender(op);
        updateQueue((all) => {
          let rest = all.filter((o) => o.qid !== op.qid);
          if (op.kind === 'add' && res?.id != null) {
            store(IDMAP, { ...load(IDMAP, {}), [op.pid]: res.id });
            rest = rest.map((o) => (o.pid === op.pid ? { ...o, pid: res.id } : o));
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

// Descartar un cambio (y lo que dependa de él si era un Pokémon nuevo)
export function discardOp(qid) {
  updateQueue((all) => {
    const op = all.find((o) => o.qid === qid);
    if (!op) return all;
    return all.filter((o) => o.qid !== qid && !(op.kind === 'add' && o.pid === op.pid));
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
