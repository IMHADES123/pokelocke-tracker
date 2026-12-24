// Sin internet, el arte oficial que todavía no se ha visto no carga. En ese caso cualquier <img> de un
// Pokémon cambia solo al sprite chico que viene con la app (public/sprites/<id>.png, scripts/download-sprites.mjs).
import { GENDER_DIFF, FEMALE_VARIETY } from './data/genderDiff';

const PATTERN = /\/sprites\/pokemon\/(?:other\/(?:official-artwork|home)\/)?(?:shiny\/)?(female\/)?(\d+)(-female)?\.png$/;
const MAX = 1025;
const VARIETIES = new Set(Object.values(FEMALE_VARIETY)); // Meowstic hembra y compañía, por su id de variedad

export const localSprite = (url) => {
  const m = String(url || '').split('?')[0].match(PATTERN);
  if (!m) return null;
  const id = Number(m[2]);
  if (VARIETIES.has(id)) return `/sprites/${id}.png`;
  if (!id || id > MAX) return null;
  // La hembra con diferencias de género tiene su propio sprite (salvo Basculegion, que va por variedad)
  if ((m[1] || m[3]) && GENDER_DIFF.has(id) && !FEMALE_VARIETY[id]) return `/sprites/female/${id}.png`;
  return `/sprites/${id}.png`;
};

export function startImageFallback() {
  // Los errores de <img> no burbujean: se escuchan en la fase de captura
  window.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    const src = img.currentSrc || img.src;
    // Ya es el sprite local (o no es de PokéAPI): que siga su curso (onError de la página, etc.)
    if (src.startsWith(`${location.origin}/sprites/`)) return;
    const local = localSprite(src);
    if (!local) return;
    // Hay reemplazo: que no lo oculten los onError de React (se ejecutan después, en la raíz)
    e.stopPropagation();
    img.removeAttribute('srcset');
    img.src = local;
  }, true);
}
