// Sesión del entrenador (Hades, Kore...) guardada en el navegador
const KEY = 'pokelocke_session';

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}
export const saveSession = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => localStorage.removeItem(KEY);

export const myName = () => getSession()?.trainer?.name || '';
const low = (t) => (t || '').trim().toLowerCase();
// ¿Alguno de esos entrenadores soy yo?
export const isMine = (...names) => names.some((n) => n && low(n) === low(myName()));

export function logout() {
  clearSession();
  window.location.href = '/';
}
