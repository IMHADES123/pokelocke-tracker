// Piezas compartidas de la Guía Pokémon: chips de tipo y buscador.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TYPE_BY_KEY, textOn } from '../data/typeChart';
import { search, otherNames, sprite } from '../guia';
import { TYPE_ICON, KIND_LABEL } from '../guiaUi';

export function Pill({ k, small, solid, icon }) {
  const t = TYPE_BY_KEY[k];
  if (!t) return null;
  return (
    <span
      className={`tt-pill${small ? ' gd-pill-sm' : ''}${solid ? ' gx-pill-solid' : ''}`}
      style={{ background: t.color, color: textOn(t.color) }}
    >
      {icon && <span aria-hidden="true">{TYPE_ICON[k]} </span>}{t.label}
    </span>
  );
}

export function OtherNames({ x }) {
  const extra = otherNames(x);
  if (extra.length === 0) return null;
  return (
    <span className="gd-other">
      {extra.map((e) => <span key={e.label}>{e.label}: <strong>{e.name}</strong></span>)}
    </span>
  );
}

// Buscador en inglés, español y latino
export function SearchBox({ g, kinds = 'pmh', placeholder, onPick, autoFocus, className = '' }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const ref = useRef(null);
  const results = useMemo(() => (g ? search(g, text, { kinds }) : []), [g, text, kinds]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const pick = (r) => { onPick(r.kind, r.x); setText(''); setOpen(false); };

  return (
    <div className={`gd-search ${className}`} ref={ref}>
      <span className="gx-search-icon" aria-hidden="true">🔍</span>
      <input
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => { setText(e.target.value); setOpen(true); setSel(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && results[sel]) pick(results[sel]);
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && text.trim() && (
        <div className="gd-results">
          {results.length === 0 && <p className="muted gd-noresult">Sin resultados</p>}
          {results.map((r, i) => (
            <button
              key={`${r.kind}${r.x.id}`}
              className={`gd-result${i === sel ? ' active' : ''}`}
              onMouseEnter={() => setSel(i)}
              onClick={() => pick(r)}
            >
              {r.kind === 'p' && <img src={sprite(r.x.id)} alt="" loading="lazy" />}
              {r.kind === 'm' && <Pill k={r.x.t} small />}
              <span className="gd-result-name">
                <strong>{r.x.es}</strong>
                {otherNames(r.x).map((o) => <small key={o.label} className="muted"> · {o.name}</small>)}
              </span>
              <span className={`gd-kind k-${r.kind}`}>{KIND_LABEL[r.kind]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

