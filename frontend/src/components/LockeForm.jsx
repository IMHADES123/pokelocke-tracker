import { useState } from 'react';
import { useTrainers } from './OwnerFilter';
import { myName } from '../session';
import { lockeTypeColor } from '../logUtils';
import { FormSection, Stepper } from './FormParts';

const STATUS = [
  { key: 'en_curso', icon: '⏳', label: 'En curso' },
  { key: 'ganado', icon: '🏆', label: 'Ganado' },
  { key: 'perdido', icon: '💀', label: 'Perdido' },
];
const DIFFICULTIES = ['Fácil', 'Estándar', 'Difícil', 'Extremo'];

const norm = (s) => (s || '').trim().toLowerCase();

export default function LockeForm({ initial, lockeTypes, series = [], onSave, onCancel }) {
  const [f, setF] = useState({
    name: initial?.name || '',
    locke_type_id: initial?.locke_type_id || lockeTypes[0]?.id || '',
    trainer: initial?.trainer || myName(),
    trainer2: initial?.trainer2 || '',
    game: initial?.game || '',
    status: initial?.status || 'en_curso',
    difficulty: initial?.difficulty || 'Estándar',
    rules: initial?.rules || '',
    series_id: initial?.series_id || '',
    start_lives: initial?.start_lives || '',
  });
  const [ns, setNs] = useState({ name: '', start_lives: 50 });
  const trainers = useTrainers();
  const partners = trainers.filter((t) => norm(t.name) !== norm(f.trainer));
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const type = lockeTypes.find((t) => t.id === Number(f.locke_type_id));
  const isDual = (type?.max_logs || 1) > 1; // Duallocke: dos entrenadores
  // El tipo dice cómo maneja las vidas: none | optional | required | series
  const livesMode = type?.lives_mode || 'none';
  const isMega = livesMode === 'series';
  const isHard = livesMode === 'required';
  const optionalLives = livesMode === 'optional';
  const presets = isHard ? [10, 15, 20] : [10, 15, 20, 25];

  const options = series.filter(
    (s) =>
      s.locke_type_id === Number(f.locke_type_id) &&
      norm(s.trainer) === norm(myName())
  );

  const submit = (e) => {
    e.preventDefault();
    const data = {
      ...f,
      locke_type_id: Number(f.locke_type_id),
      trainer2: isDual ? f.trainer2.trim() : null,
      series_id: null,
      start_lives: null,
    };
    if (isMega) {
      if (f.series_id === 'new') {
        data.new_series = { name: ns.name.trim(), start_lives: Number(ns.start_lives) || 50 };
      } else if (options.some((s) => String(s.id) === String(f.series_id))) {
        data.series_id = Number(f.series_id);
      }
    } else if (isHard || optionalLives) {
      const n = Number(f.start_lives);
      if (n > 0) data.start_lives = n;
      else if (isHard) data.start_lives = presets[0]; // vidas obligatorias
    }
    onSave(data);
  };

  const tc = lockeTypeColor(type?.name || '');
  const st = STATUS.find((x) => x.key === f.status) || STATUS[0];
  const colorOf = (n) => trainers.find((t) => norm(t.name) === norm(n))?.color || '#3a3a48';
  const setLives = (v) => setF((p) => ({ ...p, start_lives: v }));

  return (
    <form className="form" onSubmit={submit}>
      <div className={`lk-preview st-${f.status}`} style={{ '--tc': tc }}>
        <span className="lk-preview-medal" aria-hidden="true">{st.icon}</span>
        <div>
          <strong>{f.name || 'Tu nuevo locke'}</strong>
          <span className="lk-preview-chips">
            {type && <span className="lk-type">{type.name}</span>}
            {f.game && <span>🎮 {f.game}</span>}
            {f.difficulty && <span>🔥 {f.difficulty}</span>}
          </span>
        </div>
      </div>

      <FormSection icon="🎮" title="El locke" tone="red">
        <label>Nombre del locke
          <input value={f.name} onChange={set('name')} required placeholder="Nuzlocke — Platinum" />
        </label>
        <div className="fp-field">
          <span className="fp-label">Tipo de locke</span>
          <div className="lk-types" role="radiogroup" aria-label="Tipo de locke">
            {lockeTypes.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={Number(f.locke_type_id) === t.id}
                className={Number(f.locke_type_id) === t.id ? 'on' : ''} style={{ '--tc': lockeTypeColor(t.name) }}
                onClick={() => setF((p) => ({ ...p, locke_type_id: t.id }))}>
                {t.name}
              </button>
            ))}
          </div>
        </div>
        <label>Juego
          <input value={f.game} onChange={set('game')} placeholder="Platinum" />
        </label>
      </FormSection>

      <FormSection icon="👥" title={isDual ? 'Entrenadores' : 'Entrenador'} tone="blue">
        <div className="lk-trainers">
          <span className="lk-trainer on" style={{ '--oc': colorOf(f.trainer) }}>
            <span className="owner-avatar" style={{ background: colorOf(f.trainer) }}>{f.trainer[0]?.toUpperCase()}</span>
            {f.trainer}
          </span>
          {isDual && <span className="lk-vs" aria-hidden="true">+</span>}
          {isDual && partners.map((t) => (
            <button key={t.id} type="button" className={`lk-trainer ${f.trainer2 === t.name ? 'on' : ''}`} style={{ '--oc': t.color }}
              aria-pressed={f.trainer2 === t.name} onClick={() => setF((p) => ({ ...p, trainer2: t.name }))}>
              <span className="owner-avatar" style={{ background: t.color }}>{t.name[0]?.toUpperCase()}</span>
              {t.name}
            </button>
          ))}
        </div>
        {isDual && (
          <>
            <input className="fp-required" value={f.trainer2} onChange={() => {}} required tabIndex={-1} aria-hidden="true" />
            <p className="form-msg">Cada uno lleva su bitácora, sus vidas y su Hall de la Fama.</p>
          </>
        )}
      </FormSection>

      <FormSection icon="🏁" title="Estado" tone="gold">
        <div className="lk-status" role="radiogroup" aria-label="Estado">
          {STATUS.map((x) => (
            <button key={x.key} type="button" role="radio" aria-checked={f.status === x.key}
              className={`s-${x.key} ${f.status === x.key ? 'on' : ''}`} onClick={() => setF((p) => ({ ...p, status: x.key }))}>
              <span aria-hidden="true">{x.icon}</span> {x.label}
            </button>
          ))}
        </div>
      </FormSection>

      {isMega && (
        <FormSection icon="❤️" title="Serie de vidas" tone="red">
          <label>Los lockes de una misma serie comparten vidas
            <select value={f.series_id} onChange={set('series_id')}>
              <option value="">— Sin serie —</option>
              {options.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.lives} vidas)</option>
              ))}
              <option value="new">+ Crear serie nueva</option>
            </select>
          </label>
          {f.series_id === 'new' && (
            <div className="form-row">
              <label>Nombre de la serie
                <input value={ns.name} required placeholder="Megalocke 1"
                  onChange={(e) => setNs((p) => ({ ...p, name: e.target.value }))} />
              </label>
              <Stepper icon="❤️" label="Vidas iniciales" value={ns.start_lives} step={5} min={1}
                onChange={(v) => setNs((p) => ({ ...p, start_lives: v }))} />
            </div>
          )}
        </FormSection>
      )}

      {(isHard || optionalLives) && (
        <FormSection icon="❤️" title="Vidas" tone="red">
          <p className="form-msg">
            {isDual ? 'Opcional: cada entrenador tiene las suyas.'
              : optionalLives ? 'Opcional, solo de este locke.' : 'Solo de este locke.'}
          </p>
          <div className="lk-lives">
            {optionalLives && (
              <button type="button" className={!f.start_lives ? 'on none' : 'none'} onClick={() => setLives('')}>
                🚫 Sin vidas
              </button>
            )}
            {presets.map((n) => (
              <button key={n} type="button" className={Number(f.start_lives) === n ? 'on' : ''} onClick={() => setLives(n)}>
                ❤️ {n}
              </button>
            ))}
          </div>
          <Stepper icon="✏️" label="Otro número" value={f.start_lives || ''} min={optionalLives ? 0 : 1}
            onChange={(v) => setLives(Number(v) > 0 ? v : '')} />
        </FormSection>
      )}

      <FormSection icon="📜" title="Reglas" tone="purple">
        <div className="fp-field">
          <span className="fp-label">Dificultad</span>
          <div className="lk-diff">
            {DIFFICULTIES.map((d, i) => (
              <button key={d} type="button" className={`d${i} ${norm(f.difficulty) === norm(d) ? 'on' : ''}`}
                onClick={() => setF((p) => ({ ...p, difficulty: d }))}>
                {['🌱', '⚖️', '🔥', '☠️'][i]} {d}
              </button>
            ))}
          </div>
          <input value={f.difficulty} onChange={set('difficulty')} aria-label="Dificultad (otra)" placeholder="Otra dificultad" />
        </div>
        <label>Reglas activas
          <input value={f.rules} onChange={set('rules')} placeholder="3 Reglas Básicas" />
        </label>
      </FormSection>

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Guardar</button>
      </div>
    </form>
  );
}
