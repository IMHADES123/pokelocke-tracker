import './Modal.css';

// Piezas de formulario con más color: vista previa del Pokémon, secciones, − / +, ♂/♀, shiny y tipos en chips

export function FormSection({ icon, title, children, tone }) {
  return (
    <fieldset className={`fs-section ${tone ? `tone-${tone}` : ''}`}>
      <legend><span aria-hidden="true">{icon}</span> {title}</legend>
      {children}
    </fieldset>
  );
}

// Tarjeta de arriba: sprite, apodo, especie y tipos, al momento mientras escribes
export function PokePreview({ image, nickname, species, types = [], shiny, loading, extra }) {
  const main = types[0]?.color || '#3a3a48';
  const second = types[1]?.color || main;
  return (
    <div className={`fp-preview ${shiny ? 'shiny' : ''}`} style={{ '--c1': main, '--c2': second }}>
      <div className="fp-sprite">
        {image
          ? <img src={image} alt="" />
          : <span className="fp-ball" aria-hidden="true" />}
        {loading && <span className="fp-spin" aria-label="Buscando" />}
        {shiny && <span className="fp-sparkle" aria-hidden="true">✨</span>}
      </div>
      <div className="fp-info">
        <strong>{nickname || 'Sin apodo'}</strong>
        <span className={`muted ${species ? 'cap' : ''}`}>{species || 'Escribe la especie…'}</span>
        <span className="fp-types">
          {types.map((t) => (
            <span key={t.id} className="fp-type" style={{ background: t.color }}>{t.name}</span>
          ))}
        </span>
        {extra}
      </div>
    </div>
  );
}

// step: de cuánto en cuánto; min = null deja bajar a negativos
export function Stepper({ icon, label, value, onChange, disabled, step = 1, min = 0 }) {
  const n = Number(value) || 0;
  const down = Math.round((n - step) * 100) / 100;
  const up = Math.round((n + step) * 100) / 100;
  return (
    <div className={`fp-stepper ${disabled ? 'off' : ''}`}>
      <span className="fp-step-label"><span aria-hidden="true">{icon}</span> {label}</span>
      <div className="fp-step-row">
        <button type="button" disabled={disabled || (min !== null && down < min)} onClick={() => onChange(down)} aria-label={`Quitar ${label}`}>−</button>
        <input
          type="number" min={min ?? undefined} step={step} inputMode={min === null ? 'decimal' : 'numeric'} value={value} disabled={disabled}
          onChange={(e) => onChange(e.target.value)} aria-label={label}
        />
        <button type="button" disabled={disabled} onClick={() => onChange(up)} aria-label={`Sumar ${label}`}>+</button>
      </div>
    </div>
  );
}

const GENDERS = [
  { key: 'M', icon: '♂', label: 'Macho' },
  { key: 'F', icon: '♀', label: 'Hembra' },
  { key: 'N', icon: '⚪', label: 'Sin género' },
];
// auto: agrega "Automático" (valor '') para usar el género de sus registros
export function GenderPicker({ value, onChange, auto = false }) {
  const list = auto ? [{ key: '', icon: '🔄', label: 'Automático' }, ...GENDERS] : GENDERS;
  return (
    <div className="fp-field">
      <span className="fp-label">Género</span>
      <div className="fp-gender" role="radiogroup" aria-label="Género">
        {list.map((g) => (
          <button
            key={g.key} type="button" role="radio" aria-checked={value === g.key}
            className={`g-${g.key || 'A'} ${value === g.key ? 'on' : ''}`} onClick={() => onChange(g.key)}
          >
            <span aria-hidden="true">{g.icon}</span> {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ShinySwitch({ checked, onChange, disabled }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} disabled={disabled}
      className={`fp-switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}
    >
      <span className="fp-switch-track"><span className="fp-switch-knob">✨</span></span>
      {checked ? 'Es shiny' : 'No es shiny'}
    </button>
  );
}

// Tipos como chips de color: el primero que tocas es el tipo 1 y el segundo el tipo 2; tocar uno elegido lo quita
export function TypePicker({ types, type1, type2, onChange, required }) {
  const a = type1 ? String(type1) : '';
  const b = type2 ? String(type2) : '';
  const toggle = (id) => {
    const s = String(id);
    if (s === a) return onChange(b, '');
    if (s === b) return onChange(a, '');
    if (!a) return onChange(s, b);
    if (!b) return onChange(a, s);
    onChange(a, s); // ya hay dos: cambia el segundo
  };
  return (
    <div className="fp-field">
      <span className="fp-label">
        Tipos <small>(toca hasta 2{required ? '; el primero es obligatorio' : ''})</small>
      </span>
      <div className="fp-types-pick">
        {types.map((t) => {
          const n = String(t.id) === a ? 1 : String(t.id) === b ? 2 : 0;
          return (
            <button
              key={t.id} type="button" className={n ? 'on' : ''} style={{ '--tc': t.color || '#555' }}
              aria-pressed={!!n} onClick={() => toggle(t.id)}
            >
              {t.name}{n ? <sup>{n}</sup> : null}
            </button>
          );
        })}
      </div>
      {/* Para que el navegador avise si falta el tipo obligatorio */}
      {required && <input className="fp-required" value={a} onChange={() => {}} required tabIndex={-1} aria-hidden="true" />}
    </div>
  );
}
