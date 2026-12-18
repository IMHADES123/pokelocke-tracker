// Piezas compartidas de los minijuegos: buscador de nombres, corazones, silueta y generaciones.
import { useMemo, useRef, useState } from 'react';
import { searchPokemon, GENS } from '../minijuegos';
import { artwork, sprite } from '../guia';

// Escribir un Pokémon (inglés o español). Sin imágenes en las sugerencias para no dar pistas,
// salvo en el Pokédle (withSprite).
export function GuessInput({ g, onGuess, disabled, used = [], withSprite, placeholder = 'Escribe un Pokémon…' }) {
  const [text, setText] = useState('');
  const [sel, setSel] = useState(0);
  const ref = useRef(null);
  const results = useMemo(
    () => (g ? searchPokemon(g, text, 7).filter((p) => !used.includes(p.id)) : []),
    [g, text, used],
  );
  const send = (p) => {
    if (!p) return;
    onGuess(p);
    setText('');
    setSel(0);
    ref.current?.focus();
  };
  return (
    <div className="mj-guess">
      <input
        ref={ref}
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        onChange={(e) => { setText(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); send(results[sel]); }
          if (e.key === 'Escape') setText('');
        }}
      />
      {text && results.length > 0 && (
        <ul className="mj-guess-list" role="listbox">
          {results.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                className={i === sel ? 'on' : ''}
                onMouseEnter={() => setSel(i)}
                onClick={() => send(p)}
              >
                {withSprite && <img src={sprite(p.id)} alt="" loading="lazy" />}
                <strong>{p.es}</strong>
                {p.en !== p.es && <small>{p.en}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {text && results.length === 0 && <div className="mj-guess-empty">No encuentro ese Pokémon</div>}
    </div>
  );
}

export function Hearts({ left, total }) {
  return (
    <span className="mj-hearts" aria-label={`${left} de ${total} vidas`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < left ? 'on' : 'off'}>{i < left ? '❤️' : '🖤'}</span>
      ))}
    </span>
  );
}

// Silueta del arte oficial; revealed = se ve a color con destello
export function Silhouette({ id, revealed, wrong }) {
  const [loadedId, setLoadedId] = useState(null);
  const loaded = loadedId === id;
  return (
    <div className={`mj-sil${revealed ? ' revealed' : ''}${wrong ? ' shake' : ''}`}>
      <span className="mj-sil-rays" aria-hidden="true" />
      {!loaded && <span className="mj-sil-loading" aria-hidden="true" />}
      <img
        key={id}
        src={artwork(id)}
        alt={revealed ? '' : 'Silueta de un Pokémon'}
        draggable="false"
        onLoad={() => setLoadedId(id)}
        onContextMenu={(e) => e.preventDefault()}
        style={{ opacity: loaded ? 1 : 0 }}
      />
    </div>
  );
}


export function GenFilter({ value, onChange }) {
  const all = value.length === 0;
  const toggle = (n) => {
    const next = value.includes(n) ? value.filter((x) => x !== n) : [...value, n].sort((a, b) => a - b);
    onChange(next.length === GENS.length ? [] : next);
  };
  return (
    <div className="mj-gens" role="group" aria-label="Generaciones">
      <button type="button" className={all ? 'on' : ''} onClick={() => onChange([])}>Todas</button>
      {GENS.map((n) => (
        <button key={n} type="button" className={!all && value.includes(n) ? 'on' : ''} onClick={() => toggle(n)}>
          Gen {n}
        </button>
      ))}
    </div>
  );
}

// Encabezado de un minijuego con botón para volver
export function GameHead({ game, onBack, children }) {
  return (
    <div className="mj-head" style={{ '--gc': game.color }}>
      <button type="button" className="mj-back" onClick={onBack} aria-label="Volver a minijuegos">←</button>
      <span className="mj-head-icon" aria-hidden="true">{game.icon}</span>
      <h2>{game.title}</h2>
      <div className="mj-head-extra">{children}</div>
    </div>
  );
}
