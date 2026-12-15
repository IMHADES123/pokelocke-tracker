import { useEffect, useRef } from 'react';
import './Modal.css';

// Color e ícono del encabezado según lo que se hace (por el título); se pueden forzar con tone / icon
const THEMES = [
  [/evoluc/i, '🧬', 'purple'],
  [/combate/i, '⚔️', 'orange'],
  [/campe/i, '👑', 'gold'],
  [/personalizar/i, '🎨', 'pink'],
  [/leyenda/i, '⭐', 'gold'],
  [/serie/i, '❤️', 'red'],
  [/bitácora/i, '📒', 'teal'],
  [/añadir pokémon/i, '🐾', 'green'],
  [/editar ficha/i, '✏️', 'blue'],
  [/tipo/i, '🏷️', 'teal'],
  [/locke/i, '🎮', 'red'],
];
const themeOf = (title = '') => THEMES.find(([re]) => re.test(title)) || [null, null, 'red'];

// Si ya cambiaste algo, pregunta antes de cerrar
const askClose = (dirty, close) => {
  if (dirty.current && !window.confirm('Tienes cambios sin guardar. ¿Cerrar de todos modos?')) return;
  close.current();
};

const FIELDS = 'input:not([type=checkbox]):not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])';

// Ventana: sube con un rebote (en celular sale desde abajo como hoja), se cierra con Esc, ✕ o tocando
// afuera, y si ya cambiaste algo pregunta antes de cerrar.
export default function Modal({ title, onClose, children, tone, icon }) {
  const [, autoIcon, autoTone] = themeOf(typeof title === 'string' ? title : '');
  const box = useRef(null);
  const dirty = useRef(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const requestClose = () => askClose(dirty, close);

  useEffect(() => {
    // En PC el cursor va al primer campo; en celular no, para que no salte el teclado
    if (window.matchMedia?.('(pointer: fine)').matches) {
      box.current?.querySelector(FIELDS)?.focus({ preventScroll: true });
    }
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('.zoom-backdrop, .evo-scene')) return;
      e.preventDefault();
      askClose(dirty, close);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, []);

  // Cualquier cambio en un campo, o un botón del formulario (− / +, ♂/♀, tipos…), cuenta como cambio
  const markInput = () => { dirty.current = true; };
  const markClick = (e) => {
    const btn = e.target.closest?.('button[type=button]');
    if (btn && btn.closest('form') && !btn.dataset.keep) dirty.current = true;
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && requestClose()}>
      <div
        ref={box}
        className={`modal tone-${tone || autoTone}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        onInput={markInput}
        onClickCapture={markClick}
      >
        <span className="modal-grab" aria-hidden="true" />
        <div className="modal-head">
          {(icon || autoIcon) && <span className="modal-icon" aria-hidden="true">{icon || autoIcon}</span>}
          <h3>{title}</h3>
          <button type="button" className="icon-btn modal-x" onClick={requestClose} aria-label="Cerrar">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
