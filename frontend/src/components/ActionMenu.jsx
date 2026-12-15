import { useEffect, useRef, useState } from 'react';

// Botón "⋯" con un menú de acciones. items: [{ label, onClick, tone: 'good' | 'bad' | 'muted', divider }]
export default function ActionMenu({ items, label = 'Más acciones' }) {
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
          {visible.map((it) => (
            <div key={it.label}>
              {it.divider && <div className="action-divider" />}
              <button
                type="button"
                role="menuitem"
                className={`action-item ${it.tone || ''}`}
                onClick={() => { setOpen(false); it.onClick(); }}
              >
                {it.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
