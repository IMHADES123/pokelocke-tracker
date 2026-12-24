// Sin internet, el arte oficial que todavía no se ha visto no carga. En ese caso cualquier <img> de un
// Pokémon cambia solo al sprite chico que viene con la app (public/sprites/<id>.png, scripts/download-sprites.mjs).
const PATTERN = /\/sprites\/pokemon\/(?:other\/(?:official-artwork|home)\/)?(?:shiny\/)?(?:female\/)?(\d+)(?:-female)?\.png$/;
const MAX = 1025;

export const localSprite = (url) => {
  const m = String(url || '').split('?')[0].match(PATTERN);
  const id = m && Number(m[1]);
  return id && id <= MAX ? `/sprites/${id}.png` : null;
};

export function startImageFallback() {
  // Los errores de <img> no burbujean: se escuchan en la fase de captura
  window.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.fallback) return;
    const local = localSprite(img.currentSrc || img.src);
    if (!local) return;
    img.dataset.fallback = '1';
    img.removeAttribute('srcset');
    img.src = local;
  }, true);
}
