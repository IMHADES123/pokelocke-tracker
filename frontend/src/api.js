const API = import.meta.env.VITE_API_URL;

import { getSession, clearSession } from './session';
import * as offline from './offline';
import { fetchPokemonInfo, prettyName } from './pokeapi';

async function send(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getSession()?.token || ''}`,
      },
      ...options,
    });
  } catch {
    throw offline.offlineError(); // sin red o el servidor no responde
  }
  if (res.status === 401 && !path.startsWith('/auth/')) {
    clearSession();
    window.location.reload();
    throw new Error('Tu sesión expiró');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    // 502/503/504: el servidor (o PokéAPI detrás de él) no está disponible por ahora
    if ([502, 503, 504].includes(res.status))
      throw offline.offlineError(data.error || 'El servidor no está disponible por ahora.');
    throw new Error(data.error || `Error ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// Las lecturas se guardan en el dispositivo. Si ya hay copia se devuelve al instante y se revisa el
// servidor por detrás (si cambió algo, las páginas recargan); sin copia se espera al servidor.
async function request(path, options = {}) {
  if (options.method && options.method !== 'GET') {
    const res = await send(path, options);
    offline.markWrite();
    return res;
  }
  const cached = offline.readCache(path);
  // (los perfiles / inicio de sesión siempre van al servidor primero)
  if (cached !== null && !offline.recentWrite() && !path.startsWith('/auth/')) {
    if (offline.shouldRevalidate(path)) {
      send(path, options)
        .then((data) => {
          offline.setOnline(true);
          if (offline.writeCache(path, data)) offline.announceFresh();
        })
        .catch((e) => { if (e.offline) offline.setOnline(false); });
    }
    return cached;
  }
  try {
    const data = await send(path, options);
    offline.writeCache(path, data);
    offline.setOnline(true);
    return data;
  } catch (e) {
    if (!e.offline || cached === null) throw e;
    offline.setOnline(false);
    return cached;
  }
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

// Perfiles y sesión
export const getTrainers = () => request('/auth/trainers');
export const login = (data) => request('/auth/login', json('POST', data));
export const changePassword = (data) => request('/auth/password', json('PUT', data));
// Mi perfil: { color, display_name, title, avatar_sprite, buddy_name, buddy_image }
export const updateProfile = (data) => request('/auth/profile', json('PUT', data));
// Foto de perfil: { data: 'data:image/...' } o { data: null } para quitarla
export const setProfilePhoto = (data) => request('/auth/photo', json('PUT', { data }));
// Personaje personalizado: { data } (subida), { url } (enlace) o {} para quitarlo
export const setCustomSprite = (body) => request('/auth/sprite', json('PUT', body));

// Catálogos
export const getLockeTypes = () => request('/catalogs/locke-types');
export const getPokemonTypes = () => request('/catalogs/pokemon-types');
export const getNatures = () => request('/catalogs/natures');
export const createLockeType = (data) =>
  request('/catalogs/locke-types', json('POST', data));

// Lockes (con lo creado / cambiado sin conexión encima)
export const getLockes = () => request('/lockes').then((l) => offline.overlayLockes(l));
export const getLocke = (id) =>
  (offline.isTemp(id) ? Promise.resolve(null) : request(`/lockes/${id}`))
    .then((l) => offline.overlayLocke(l, id));
export const deleteLocke = (id) => request(`/lockes/${id}`, { method: 'DELETE' });
export const getLockesFull = (typeId) =>
  request(`/lockes/full${typeId ? `?type_id=${typeId}` : ''}`)
    .then((l) => offline.overlayLockes(l, { typeId }));

// Combates al mejor de 3 (Duallocke)
export const getBattles = (lockeId) =>
  (offline.isTemp(lockeId)
    ? Promise.reject(offline.offlineError('Los combates se registran cuando el locke nuevo ya se haya subido (con internet).'))
    : request(`/lockes/${lockeId}/battles`));
export const addBattle = (lockeId, data) =>
  request(`/lockes/${lockeId}/battles`, json('POST', data));
export const updateBattle = (lockeId, id, data) =>
  request(`/lockes/${lockeId}/battles/${id}`, json('PUT', data));
export const deleteBattle = (lockeId, id) =>
  request(`/lockes/${lockeId}/battles/${id}`, { method: 'DELETE' });

// Bitácoras de puntuación
export const getScoreLogs = () => request('/scores/logs').then(offline.overlayLogs);
export const getScoreLog = (id) =>
  (offline.isTemp(id) ? Promise.resolve(offline.getBaseLog(id)) : request(`/scores/logs/${id}`))
    .then(offline.overlayLog);
export const deleteScoreLog = (id) => request(`/scores/logs/${id}`, { method: 'DELETE' });

// Al sincronizar, completa con PokéAPI lo que se registró sin internet (imagen y tipos)
async function completeInfo(data, queued = false) {
  const { _fill, ...d } = data;
  // (la habilidad vacía solo se completa en lo registrado sin conexión)
  const needAbility = queued && 'ability' in d && !d.ability;
  if (!_fill && d.image_url && d.type1_id && !needAbility) return d;
  let info;
  try {
    info = await fetchPokemonInfo(d.species, { gender: d.gender });
  } catch (e) {
    if (e instanceof TypeError) throw offline.offlineError('PokéAPI no responde por ahora.');
    throw new Error(`PokéAPI no conoce "${d.species}". Corrige la especie (en inglés).`);
  }
  const types = offline.readCache('/catalogs/pokemon-types') || [];
  const typeId = (name) => types.find((t) => t.name.toLowerCase() === name)?.id || null;
  const image = (d.shiny ? info.shinyImage : info.image) || null;
  // Campeón registrado sin internet: también su habilidad
  const ability = needAbility
    ? { ability: info.ability || '', ability_description: d.ability_description || info.description || '' } : {};
  return {
    ...d,
    ...ability,
    species: _fill ? prettyName(d.species.trim().toLowerCase().replace(/\s+/g, '-')) : d.species,
    image_url: _fill || !d.image_url ? image || d.image_url : d.image_url,
    type1_id: _fill || !d.type1_id ? typeId(info.types[0]) : d.type1_id,
    type2_id: _fill || !d.type1_id ? (info.types[1] ? typeId(info.types[1]) : null) : d.type2_id,
  };
}

// Requests reales de cada cambio (también los usa la sincronización)
const SEND = {
  add: (op, queued) => completeInfo(op.data, queued).then((d) =>
    request(`/scores/logs/${op.logId}/pokemon`, json('POST', d))),
  update: (op, queued) => completeInfo(op.data, queued).then((d) =>
    request(`/scores/pokemon/${op.pid}`, json('PUT', d))),
  evolve: (op, queued) => completeInfo(op.data, queued).then((d) =>
    request(`/scores/pokemon/${op.pid}/evolve`, json('PATCH', d))),
  stat: (op) => request(`/scores/pokemon/${op.pid}/stat`, json('PATCH', op.data)),
  dead: (op) => request(`/scores/pokemon/${op.pid}/dead`, json('PATCH', op.data)),
  delete: (op) => request(`/scores/pokemon/${op.pid}`, { method: 'DELETE' }),
  'log-create': (op) => request('/scores/logs', json('POST', { ...op.data, locke_id: op.lockeId })),
  'locke-create': (op) => request('/lockes', json('POST', op.data)),
  'locke-update': (op) => request(`/lockes/${op.lockeId}`, json('PUT', op.data)),
  'locke-status': (op) => request(`/lockes/${op.lockeId}/status`, json('PATCH', op.data)),
  'champ-add': (op, queued) => completeInfo(op.data, queued).then((d) =>
    request(`/lockes/${op.lockeId}/champions`, json('POST', d))),
  'champ-update': (op, queued) => completeInfo(op.data, queued).then((d) =>
    request(`/lockes/${op.lockeId}/champions/${op.champId}`, json('PUT', d))),
  'champ-delete': (op) =>
    request(`/lockes/${op.lockeId}/champions/${op.champId}`, { method: 'DELETE' }),
};
// Si un intento anterior pudo llegar al servidor (se cortó la respuesta), antes de crear de nuevo
// se busca si ya existe, para no duplicar lockes, bitácoras, campeones ni Pokémon
const low = (t) => (t || '').trim().toLowerCase();
const ALREADY = {
  'locke-create': async (op) => (await send('/lockes')).find((l) =>
    l.name === op.data.name && low(l.trainer) === low(op.data.trainer) && (l.game || '') === (op.data.game || '')),
  'log-create': async (op) => (await send('/scores/logs')).find((l) =>
    l.locke_id === op.lockeId && low(l.trainer) === low(op.trainer)),
  'champ-add': async (op) => (await send(`/lockes/${op.lockeId}`)).champions?.find((c) =>
    low(c.nickname) === low(op.data.nickname) && low(c.species) === low(op.data.species)),
  add: async (op) => (await send(`/scores/logs/${op.logId}`)).pokemon?.find((p) =>
    low(p.nickname) === low(op.data.nickname) && low(p.species) === low(op.data.species)),
};
offline.setSender(async (op) => {
  if (op.tried && ALREADY[op.kind]) {
    const found = await ALREADY[op.kind](op);
    if (found) return found;
  }
  return SEND[op.kind](op, true);
});

// Cambios que funcionan sin conexión (se guardan en cola y se suben al volver el internet)
const change = (op) => offline.write(op, (o) => SEND[o.kind](o));
export const addScorePokemon = (logId, data) => change({ kind: 'add', logId, data });
export const updateScorePokemon = (id, data) => change({ kind: 'update', pid: id, data });
export const changeScoreStat = (id, field, delta) =>
  change({ kind: 'stat', pid: id, data: { field, delta } });
export const setScoreDead = (id, is_dead, death_cause = null) =>
  change({ kind: 'dead', pid: id, data: { is_dead, death_cause: is_dead ? death_cause : null } });
export const evolveScorePokemon = (id, data) => change({ kind: 'evolve', pid: id, data });
export const deleteScorePokemon = (id) => change({ kind: 'delete', pid: id });
export const createScoreLog = (data) => change({ kind: 'log-create', data });
export const createLocke = (data) => change({ kind: 'locke-create', data });
export const updateLocke = (id, data) => change({ kind: 'locke-update', lockeId: id, data });
export const setLockeStatus = (id, status) =>
  change({ kind: 'locke-status', lockeId: id, data: { status } });
export const addChampion = (lockeId, data) => change({ kind: 'champ-add', lockeId, data });
export const updateChampion = (lockeId, id, data) =>
  change({ kind: 'champ-update', lockeId, champId: id, data });
export const deleteChampion = (lockeId, id) => change({ kind: 'champ-delete', lockeId, champId: id });

// Al abrir la app con conexión: guarda en el dispositivo lo necesario para usarla sin internet
// (y de paso despierta al servidor). Va por detrás; los errores no importan.
export async function warmCache() {
  const quiet = (p) => p.catch(() => null);
  await Promise.all([
    getLockeTypes(), getPokemonTypes(), getNatures(), getSeries(), getLockesFull(), getLockes(),
  ].map(quiet));
  const logs = await quiet(getScoreLogs());
  for (const l of (logs || []).filter((x) => x.locke_status === 'en_curso' && !offline.isTemp(x.id)))
    await quiet(getScoreLog(l.id));
  await quiet(getLegends());
  warmImages();
}

// Guarda (una vez al día) el arte oficial de los Pokémon de ustedes: bitácoras en curso, Hall de la Fama
// y leyendas. El service worker lo guarda en caché; el resto se ve como sprite chico sin internet.
async function warmImages() {
  const KEY = 'pl_img_warm';
  if (!navigator.onLine || Date.now() - Number(localStorage.getItem(KEY) || 0) < 864e5) return;
  const urls = new Set();
  const add = (u) => { if (u && /^https?:/.test(u)) urls.add(u); };
  for (const l of offline.readCache('/lockes/full') || []) (l.champions || []).forEach((c) => add(c.image_url));
  for (const l of (offline.readCache('/scores/logs') || []).filter((x) => x.locke_status === 'en_curso'))
    (offline.readCache(`/scores/logs/${l.id}`)?.pokemon || []).forEach((p) => add(p.image_url));
  for (const l of offline.readCache('/legends') || []) { add(l.custom_image); add(l.image_url); }
  const list = [...urls].slice(0, 400);
  const worker = async () => {
    for (let u = list.shift(); u; u = list.shift()) await fetch(u, { mode: 'no-cors' }).catch(() => null);
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  localStorage.setItem(KEY, String(Date.now()));
}

export const getLegends = () => request('/legends');
export const getLegendSources = () => request('/legends/sources');
export const createLegend = (data) => request('/legends', json('POST', data));
export const updateLegend = (id, data) => request(`/legends/${id}`, json('PUT', data));
export const deleteLegend = (id) => request(`/legends/${id}`, { method: 'DELETE' });
// Imagen personalizada: { nickname, evo_line, url } o { ..., data } (subida); vacío = quitarla
export const setLegendImage = (data) => request('/legends/image', json('PUT', data));

// Las imágenes subidas vienen como '/api/legend-images/...': se piden al servidor de la API
export const imageSrc = (url) =>
  url && url.startsWith('/') ? `${API.replace(/\/api\/?$/, '')}${url}` : url;
// Series (vidas compartidas)
// Estadísticas (todo lo registrado, en filas compactas)
export const getStats = () => request('/stats');

// Minijuegos: { today, results: [...] } y guardar una partida terminada { game, day?, won, attempts, score, detail }
export const getMinigames = () => request('/minigames');
export const saveMinigame = (data) => request('/minigames', json('POST', data));
export const getSeries = () => request('/series');
export const createSeries = (data) => request('/series', json('POST', data));
export const updateSeries = (id, data) => request(`/series/${id}`, json('PUT', data));
export const deleteSeries = (id) => request(`/series/${id}`, { method: 'DELETE' });