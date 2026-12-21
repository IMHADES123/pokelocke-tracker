import { useState } from 'react';

const low = (s) => (s || '').trim().toLowerCase();

// Entrenadores de un locke que todavía no tienen bitácora en él
// (los lockes normales admiten una; el Duallocke, una por cada uno de sus dos entrenadores)
const freeTrainers = (locke, logs, me) => {
  const all = (locke.max_logs || 1) > 1 && locke.trainer2
    ? [locke.trainer, locke.trainer2]
    : [locke.trainer];
  const taken = new Set(logs.filter((g) => g.locke_id === locke.id).map((g) => low(g.trainer)));
  // Solo puedes crear tu propia bitácora
  return all.filter((t) => !taken.has(low(t)) && (!me || low(t) === low(me)));
};

export default function ScoreLogForm({ lockes, logs = [], me, onSave, onCancel }) {
  const options = lockes
    .map((l) => ({ ...l, free: freeTrainers(l, logs, me) }))
    .filter((l) => l.free.length > 0);

  const [lockeId, setLockeId] = useState(options[0]?.id || '');
  const [trainer, setTrainer] = useState(options[0]?.free[0] || '');
  const [name, setName] = useState('');

  if (options.length === 0) {
    return (
      <div className="form">
        <p className="muted">
          {lockes.length === 0
            ? 'No tienes lockes en curso. Primero crea uno en la sección Administrar con estado “En curso”.'
            : 'Todos tus lockes en curso ya tienen su bitácora. Para otra partida crea un locke nuevo (por ejemplo “Rojo Fuego Nuzlocke 2”).'}
        </p>
        <div className="form-actions">
          <button className="btn-ghost" onClick={onCancel}>Cerrar</button>
        </div>
      </div>
    );
  }

  const current = options.find((l) => String(l.id) === String(lockeId)) || options[0];

  const chooseLocke = (id) => {
    setLockeId(id);
    const l = options.find((x) => String(x.id) === String(id));
    setTrainer(l?.free[0] || '');
  };

  const submit = (e) => {
    e.preventDefault();
    // (un locke creado sin conexión tiene id temporal en texto: no se convierte a número)
    onSave({ locke_id: current.id, trainer, name });
  };

  return (
    <form className="form" onSubmit={submit}>
      <label>Locke que estás jugando
        <select value={current.id} onChange={(e) => chooseLocke(e.target.value)}>
          {options.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      {current.free.length > 1 ? (
        <label>Entrenador de esta bitácora
          <select value={trainer} onChange={(e) => setTrainer(e.target.value)}>
            {current.free.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      ) : (
        <p className="muted">Entrenador: {current.free[0]}</p>
      )}
      <label>Nombre de la bitácora (opcional)
        <input value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Si lo dejas vacío usa el nombre del locke" />
      </label>
      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Crear</button>
      </div>
    </form>
  );
}
