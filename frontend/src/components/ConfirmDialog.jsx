import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import TypeBadge from './TypeBadge';
import './ConfirmDialog.css';

// Ventana de confirmación propia (reemplaza window.confirm en muertes, revivir y borrados).
// Uso: const [confirmUi, ask] = useConfirm();  if (!(await ask({ title: '…' }))) return;  …  {confirmUi}
//
// Opciones de ask():
//   tone: 'danger' (rojo, por defecto) | 'death' | 'revive' (verde) | 'win' (dorado) | 'warn' (ámbar)
//   icon, title, subtitle, confirmLabel, cancelLabel
//   pokemon: ficha a mostrar (image_url, nickname, species, type1/_color, type2/_color, shiny, kills…)
//   facts: [{ value, label }]   team: [pokemon]   intro: texto antes de los datos
//   note: texto o JSX en un recuadro;  noteTone: 'danger' | 'warn' | 'good' | 'info'
//   input: { label, placeholder, chips, maxLength } → un campo opcional; al confirmar ask() devuelve { value }
export function useConfirm() {
  const [req, setReq] = useState(null);
  const ask = useCallback((opts) => new Promise((resolve) => setReq({ ...opts, resolve })), []);
  const close = (ok) => {
    req?.resolve(ok);
    setReq(null);
  };
  const ui = req ? <ConfirmDialog {...req} onClose={close} /> : null;
  return [ui, ask];
}

const ICONS = { danger: '🗑️', death: '💀', revive: '💚', win: '🏆', warn: '⚠️' };

function PokeRow({ p, tone }) {
  const tc = p.type1_color || '#55556a';
  return (
    <div className={`cd-poke ${tone === 'revive' ? 'gray' : ''}`}>
      <span className={`cd-poke-ball ${p.shiny ? 'shiny' : ''}`} style={{ '--tc': tc }}>
        {p.image_url && <img src={p.image_url} alt={p.species} />}
        {p.shiny && <span className="cd-star" aria-label="Shiny">✦</span>}
      </span>
      <div className="cd-poke-info">
        <strong>{p.nickname} <span className="muted">{p.species}</span></strong>
        <div className="badges">
          {p.type1 && <TypeBadge name={p.type1} color={p.type1_color} solid />}
          {p.type2 && <TypeBadge name={p.type2} color={p.type2_color} solid />}
        </div>
        {p.kills != null && (
          <span className="cd-poke-stats">
            <b>{p.kills}</b> kills · <b>{p.assists}</b> asist. · <b>{p.mvps}</b> MVP
            {p.score != null && <> · <b className="pts">{Number(p.score)} pts</b></>}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ConfirmDialog({
  tone = 'danger', icon, title, subtitle, intro, pokemon, facts, team, note, noteTone, input,
  confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', onClose,
}) {
  const cancelRef = useRef(null);
  const [value, setValue] = useState('');
  const confirm = () => onClose(input ? { value: value.trim() } : true);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    // Esc cancela; se captura antes para no cerrar también la ventana de abajo
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close.current(false);
    };
    window.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
    };
  }, []);

  return createPortal(
    <div className="cd-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose(false)}>
      <div className={`cd-box tone-${tone}`} role="alertdialog" aria-modal="true" aria-labelledby="cd-title">
        <header className="cd-head">
          <span className="cd-icon" aria-hidden="true">{icon || ICONS[tone] || '❔'}</span>
          <div>
            <h2 id="cd-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </header>
        <div className="cd-body">
          {pokemon && <PokeRow p={pokemon} tone={tone} />}
          {intro && <p className="cd-intro">{intro}</p>}
          {facts?.length > 0 && (
            <div className="cd-facts">
              {facts.map((f) => (
                <div key={f.label} className="cd-fact"><b>{f.value}</b><span>{f.label}</span></div>
              ))}
            </div>
          )}
          {team?.length > 0 && (
            <div className="cd-team">
              {team.slice(0, 12).map((p) => (
                <span key={p.id} className={`cd-mini ${p.is_dead ? 'dead' : ''} ${p.shiny ? 'shiny' : ''}`}
                  style={{ '--tc': p.type1_color || '#55556a' }} title={p.nickname}>
                  {p.image_url && <img src={p.image_url} alt={p.species} loading="lazy" />}
                </span>
              ))}
              {team.length > 12 && <span className="cd-more">+{team.length - 12}</span>}
            </div>
          )}
          {input && (
            <div className="cd-input">
              <label htmlFor="cd-field">{input.label}</label>
              <input id="cd-field" type="text" value={value} maxLength={input.maxLength || 120}
                placeholder={input.placeholder} autoComplete="off"
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirm(); } }} />
              {input.chips?.length > 0 && (
                <div className="cd-chips">
                  {input.chips.map((c) => (
                    <button key={c} type="button" className={`cd-chip ${value === c ? 'on' : ''}`}
                      onClick={() => setValue(value === c ? '' : c)}>{c}</button>
                  ))}
                </div>
              )}
            </div>
          )}
          {note && <div className={`cd-note ${noteTone || (tone === 'revive' ? 'good' : tone === 'win' ? 'info' : 'danger')}`}>{note}</div>}
        </div>
        <footer className="cd-actions">
          <button ref={cancelRef} type="button" className="cd-btn ghost" onClick={() => onClose(false)}>{cancelLabel}</button>
          <button type="button" className="cd-btn go" onClick={confirm}>{confirmLabel}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
