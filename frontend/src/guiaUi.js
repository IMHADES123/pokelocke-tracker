// Datos y utilidades de la Guía (colores, íconos de tipo, recientes/favoritos, Pokémon del día).
import { useState } from 'react';
import { TYPE_BY_KEY } from './data/typeChart';

export const TYPE_ICON = {
  Normal: '⚪', Fire: '🔥', Water: '💧', Electric: '⚡', Grass: '🌿', Ice: '❄️', Fighting: '🥊',
  Poison: '☠️', Ground: '⛰️', Flying: '🪶', Psychic: '🔮', Bug: '🐛', Rock: '🪨', Ghost: '👻',
  Dragon: '🐉', Dark: '🌑', Steel: '⚙️', Fairy: '🧚',
};
export const KIND_LABEL = { p: 'Pokémon', m: 'Movimiento', h: 'Habilidad' };

export const typeColor = (k) => TYPE_BY_KEY[k]?.color || '#8b8b99';

// Fondo de un encabezado con los colores de sus tipos
export function typeBg(types) {
  const a = typeColor(types[0]);
  const b = types[1] ? typeColor(types[1]) : '#16161d';
  return `radial-gradient(circle at 22% 50%, #ffffff30, transparent 42%), linear-gradient(120deg, ${a} 0%, ${a}cc 45%, ${b} 100%)`;
}

// Recientes y favoritos (en este dispositivo)
const RECENT_KEY = 'pl_guia_recientes';
const FAV_KEY = 'pl_guia_favoritos';
const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
};

export function useGuiaMemory() {
  const [recent, setRecent] = useState(() => read(RECENT_KEY));
  const [favs, setFavs] = useState(() => read(FAV_KEY));

  const remember = (kind, k) => setRecent((list) => {
    const next = [{ kind, k }, ...list.filter((x) => !(x.kind === kind && x.k === k))].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    return next;
  });
  const toggleFav = (k) => setFavs((list) => {
    const next = list.includes(k) ? list.filter((x) => x !== k) : [k, ...list].slice(0, 24);
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
    return next;
  });
  return { recent, favs, remember, toggleFav, isFav: (k) => favs.includes(k) };
}

// Pokémon del día: el mismo para todos en un día, cambia a medianoche
export function pokemonOfDay(g, date = new Date()) {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
  const h = (Math.imul(day + 7, 2654435761) >>> 0) % g.pokemon.length;
  return g.pokemon[h];
}

export const STAT_INFO = [
  { label: 'PS', short: 'PS', color: '#4ade80' },
  { label: 'Ataque', short: 'Atq', color: '#f87171' },
  { label: 'Defensa', short: 'Def', color: '#fb923c' },
  { label: 'At. Esp.', short: 'AEsp', color: '#60a5fa' },
  { label: 'Def. Esp.', short: 'DEsp', color: '#a78bfa' },
  { label: 'Velocidad', short: 'Vel', color: '#f472b6' },
];
