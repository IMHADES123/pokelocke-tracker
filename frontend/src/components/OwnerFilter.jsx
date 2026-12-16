import { useEffect, useState } from 'react';
import { getTrainers } from '../api';
import { myName } from '../session';
import TrainerAvatar from './TrainerAvatar';

const low = (t) => (t || '').trim().toLowerCase();
let cache = null;
let pending = null;
const subs = new Set();

// Vuelve a pedir los perfiles (p. ej. al guardar "Mi perfil") y avisa a todos los que los usan
export function refreshTrainers() {
  if (!pending) {
    pending = getTrainers()
      .then((t) => { cache = t; subs.forEach((f) => f(t)); return t; })
      .finally(() => { pending = null; });
  }
  return pending;
}

// Lista de perfiles registrados (se pide una sola vez y se comparte)
export function useTrainers() {
  const [list, setList] = useState(cache || []);
  useEffect(() => {
    subs.add(setList);
    if (!cache) refreshTrainers().catch(() => {});
    return () => { subs.delete(setList); };
  }, []);
  return list;
}

// Perfil de un entrenador por nombre (o undefined si aún no carga)
export function useTrainer(name) {
  const list = useTrainers();
  return list.find((t) => low(t.name) === low(name));
}
// Nombre para mostrar (o el de entrada si no eligió otro)
export const shownName = (t, fallback = '') => t?.display_name || t?.name || fallback;

// ¿El elemento pasa el filtro? 'all' = todos, si no es el nombre del entrenador
export const passes = (filter, ...owners) =>
  filter === 'all' || owners.some((o) => o && low(o) === low(filter));

// Pastillas "Mío / <el otro> / Todos" con avatar y un indicador que se desliza
export default function OwnerFilter({ value, onChange }) {
  const trainers = useTrainers();
  const me = myName();
  const color = (n) => trainers.find((t) => low(t.name) === low(n))?.color || '#3a3a48';
  const others = trainers.filter((t) => low(t.name) !== low(me));
  const options = [
    { key: me, label: 'Mío', ini: me[0]?.toUpperCase() || '?', color: color(me) },
    ...others.map((t) => ({ key: t.name, label: t.name, ini: t.name[0]?.toUpperCase(), color: t.color })),
    { key: 'all', label: 'Todos', ini: '★', color: '#3a3a48' },
  ];
  const index = Math.max(0, options.findIndex((o) => low(value) === low(o.key)));
  return (
    <div
      className="owner-filter"
      role="group"
      aria-label="Filtrar por entrenador"
      style={{ '--n': options.length, '--i': index }}
    >
      <span className="owner-indicator" aria-hidden="true" />
      {options.map((o, i) => (
        <button
          key={o.key}
          type="button"
          className={`owner-pill ${i === index ? 'active' : ''}`}
          aria-pressed={i === index}
          onClick={() => onChange(o.key)}
        >
          {o.key === 'all'
            ? <span className="owner-avatar" style={{ background: o.color }}>{o.ini}</span>
            : <TrainerAvatar name={o.key} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
