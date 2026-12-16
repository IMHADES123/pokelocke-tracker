import { useEffect, useRef, useState } from 'react';

// Botón "⋯" con un menú de acciones.
// items: [{ label, onClick, tone: 'good' | 'bad' | 'muted', divider, icon, desc }]
// title / subtitle: encabezado opcional del menú (p. ej. nombre del locke y su estado)
export default function ActionMenu({ items, label = 'Más acciones', title, subtitle }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const visible = items.filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <div className="action-menu" ref={ref}>
      <button
        type="button"
        className="dots-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⋯
      </button>
      {open && (
        <div className="action-list" role="menu">
          {title && (
            <div className="action-head">
              <strong>{title}</strong>
              {subtitle && <span>{subtitle}</span>}
            </div>
          )}
          {visible.map((it) => (
            <div key={it.label}>
              {it.divider && <div className="action-divider" />}
              <button
                type="button"
                role="menuitem"
                className={`action-item ${it.tone || ''}${it.icon ? ' rich' : ''}`}
                onClick={() => { setOpen(false); it.onClick(); }}
              >
                {it.icon ? (
                  <>
                    <span className="action-icon" aria-hidden="true">{it.icon}</span>
                    <span className="action-text">
                      <span className="action-label">{it.label}</span>
                      {it.desc && <span className="action-desc">{it.desc}</span>}
                    </span>
                  </>
                ) : it.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
