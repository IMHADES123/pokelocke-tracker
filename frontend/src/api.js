const API = import.meta.env.VITE_API_URL;

import { getSession, clearSession } from './session';

async function request(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getSession()?.token || ''}`,
    },
    ...options,
  });
  if (res.status === 401 && !path.startsWith('/auth/')) {
    clearSession();
    window.location.reload();
    throw new Error('Tu sesión expiró');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Error ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

// Perfiles y sesión
export const getTrainers = () => request('/auth/trainers');
export const login = (data) => request('/auth/login', json('POST', data));
export const changePassword = (data) => request('/auth/password', json('PUT', data));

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
export const getScoreLogs = () => request('/scores/logs');
export const getScoreLog = (id) => request(`/scores/logs/${id}`);
export const createScoreLog = (data) => request('/scores/logs', json('POST', data));
export const deleteScoreLog = (id) => request(`/scores/logs/${id}`, { method: 'DELETE' });
export const addScorePokemon = (logId, data) =>
  request(`/scores/logs/${logId}/pokemon`, json('POST', data));
export const updateScorePokemon = (id, data) =>
  request(`/scores/pokemon/${id}`, json('PUT', data));
export const changeScoreStat = (id, field, delta) =>
  request(`/scores/pokemon/${id}/stat`, json('PATCH', { field, delta }));
export const setScoreDead = (id, is_dead) =>
  request(`/scores/pokemon/${id}/dead`, json('PATCH', { is_dead }));
export const deleteScorePokemon = (id) =>
  request(`/scores/pokemon/${id}`, { method: 'DELETE' });
export const getLegends = () => request('/legends');
export const getLegendSources = () => request('/legends/sources');
export const createLegend = (data) => request('/legends', json('POST', data));
export const updateLegend = (id, data) => request(`/legends/${id}`, json('PUT', data));
export const deleteLegend = (id) => request(`/legends/${id}`, { method: 'DELETE' });
export const evolveScorePokemon = (id, data) =>
  request(`/scores/pokemon/${id}/evolve`, json('PATCH', data));
export const setLockeStatus = (id, status) =>
  request(`/lockes/${id}/status`, json('PATCH', { status }));
// Series (vidas compartidas)
export const getSeries = () => request('/series');
export const createSeries = (data) => request('/series', json('POST', data));
export const updateSeries = (id, data) => request(`/series/${id}`, json('PUT', data));
export const deleteSeries = (id) => request(`/series/${id}`, { method: 'DELETE' });