import { useState } from 'react';

const MODES = [
  { value: 'none', label: 'Sin vidas' },
  { value: 'optional', label: 'Vidas opcionales (cada locke decide)' },
  { value: 'required', label: 'Vidas obligatorias' },
  { value: 'series', label: 'Series de vidas compartidas (como Megalocke)' },
];

export default function LockeTypeForm({ onSave, onCancel }) {
  const [name, setName] = useState('');
  const [livesMode, setLivesMode] = useState('none');
  const [dual, setDual] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    onSave({ name: name.trim(), lives_mode: livesMode, max_logs: dual ? 2 : 1 });
  };

  return (
    <form className="form" onSubmit={submit}>
      <label>Nombre del tipo
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus
          placeholder="Wedlocke" />
      </label>
      <label>Vidas
        <select value={livesMode} onChange={(e) => setLivesMode(e.target.value)}>
          {MODES.filter((m) => !(dual && m.value === 'series')).map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={dual}
          onChange={(e) => {
            setDual(e.target.checked);
            if (e.target.checked && livesMode === 'series') setLivesMode('optional');
          }} />
        Lo juegan dos entrenadores (una bitácora y un Hall de la Fama para cada uno)
      </label>
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Crear</button>
      </div>
    </form>
  );
}
