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

// Las lecturas se guardan en el dispositivo; sin conexión se devuelve lo último guardado
async function request(path, options = {}) {
  if (options.method && options.method !== 'GET') return send(path, options);
  try {
    const data = await send(path, options);
    offline.writeCache(path, data);
    offline.setOnline(true);
    return data;
  } catch (e) {
    const cached = e.offline ? offline.readCache(path) : null;
    if (cached === null) throw e;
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

// Lockes
export const getLockes = () => request('/lockes');
export const getLocke = (id) => request(`/lockes/${id}`);
export const createLocke = (data) => request('/lockes', json('POST', data));
export const updateLocke = (id, data) => request(`/lockes/${id}`, json('PUT', data));
export const deleteLocke = (id) => request(`/lockes/${id}`, { method: 'DELETE' });
export const getLockesFull = (typeId) =>
  request(`/lockes/full${typeId ? `?type_id=${typeId}` : ''}`);

// Campeones
export const addChampion = (lockeId, data) =>
  request(`/lockes/${lockeId}/champions`, json('POST', data));
export const updateChampion = (lockeId, id, data) =>
  request(`/lockes/${lockeId}/champions/${id}`, json('PUT', data));
export const deleteChampion = (lockeId, id) =>
  request(`/lockes/${lockeId}/champions/${id}`, { method: 'DELETE' });
// Combates al mejor de 3 (Duallocke)
export const getBattles = (lockeId) => request(`/lockes/${lockeId}/battles`);
export const addBattle = (lockeId, data) =>
  request(`/lockes/${lockeId}/battles`, json('POST', data));
export const updateBattle = (lockeId, id, data) =>
  request(`/lockes/${lockeId}/battles/${id}`, json('PUT', data));
export const deleteBattle = (lockeId, id) =>
  request(`/lockes/${lockeId}/battles/${id}`, { method: 'DELETE' });

// Bitácoras de puntuación
export const getScoreLogs = () => request('/scores/logs').then(offline.overlayLogs);
export const getScoreLog = (id) => request(`/scores/logs/${id}`).then(offline.overlayLog);
export const createScoreLog = (data) => request('/scores/logs', json('POST', data));
export const deleteScoreLog = (id) => request(`/scores/logs/${id}`, { method: 'DELETE' });

// Al sincronizar, completa con PokéAPI lo que se registró sin internet (imagen y tipos)
async function completeInfo(data) {
  const { _fill, ...d } = data;
  if (!_fill && d.image_url && d.type1_id) return d;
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
  return {
    ...d,
    species: _fill ? prettyName(d.species.trim().toLowerCase().replace(/\s+/g, '-')) : d.species,
    image_url: _fill || !d.image_url ? image || d.image_url : d.image_url,
    type1_id: _fill || !d.type1_id ? typeId(info.types[0]) : d.type1_id,
    type2_id: _fill || !d.type1_id ? (info.types[1] ? typeId(info.types[1]) : null) : d.type2_id,
  };
}

// Requests reales de cada cambio (también los usa la sincronización)
const SEND = {
  add: (op) => completeInfo(op.data).then((d) =>
    request(`/scores/logs/${op.logId}/pokemon`, json('POST', d))),
  update: (op) => completeInfo(op.data).then((d) =>
    request(`/scores/pokemon/${op.pid}`, json('PUT', d))),
  evolve: (op) => completeInfo(op.data).then((d) =>
    request(`/scores/pokemon/${op.pid}/evolve`, json('PATCH', d))),
  stat: (op) => request(`/scores/pokemon/${op.pid}/stat`, json('PATCH', op.data)),
  dead: (op) => request(`/scores/pokemon/${op.pid}/dead`, json('PATCH', op.data)),
  delete: (op) => request(`/scores/pokemon/${op.pid}`, { method: 'DELETE' }),
};
offline.setSender((op) => SEND[op.kind](op));

// Cambios a los Pokémon de una bitácora: funcionan sin conexión (se guardan en cola)
const change = (op) => offline.write(op, (pid) => SEND[op.kind]({ ...op, pid }));
export const addScorePokemon = (logId, data) => change({ kind: 'add', logId, data });
export const updateScorePokemon = (id, data) => change({ kind: 'update', pid: id, data });
export const changeScoreStat = (id, field, delta) =>
  change({ kind: 'stat', pid: id, data: { field, delta } });
export const setScoreDead = (id, is_dead, death_cause = null) =>
  change({ kind: 'dead', pid: id, data: { is_dead, death_cause: is_dead ? death_cause : null } });
export const evolveScorePokemon = (id, data) => change({ kind: 'evolve', pid: id, data });
export const deleteScorePokemon = (id) => change({ kind: 'delete', pid: id });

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
export const setLockeStatus = (id, status) =>
  request(`/lockes/${id}/status`, json('PATCH', { status }));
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