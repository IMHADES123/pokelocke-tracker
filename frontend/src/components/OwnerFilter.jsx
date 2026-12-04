import { useEffect, useState } from 'react';
import { getTrainers } from '../api';
import { myName } from '../session';

const low = (t) => (t || '').trim().toLowerCase();
let cache = null;

// Lista de perfiles registrados (se pide una sola vez)
export function useTrainers() {
  const [list, setList] = useState(cache || []);
  useEffect(() => {
    if (cache) return;
    getTrainers().then((t) => { cache = t; setList(t); }).catch(() => {});
  }, []);
  return list;
}

// ¿El elemento pasa el filtro? 'all' = todos, si no es el nombre del entrenador
export const passes = (filter, ...owners) =>
  filter === 'all' || owners.some((o) => o && low(o) === low(filter));

// Botones "Mío / <el otro> / Todos"
export default function OwnerFilter({ value, onChange }) {
  const trainers = useTrainers();
  const me = myName();
  const others = trainers.filter((t) => low(t.name) !== low(me));
  const options = [
    { key: me, label: 'Mío' },
    ...others.map((t) => ({ key: t.name, label: t.name })),
    { key: 'all', label: 'Todos' },
  ];
  return (
    <div className="owner-filter" role="group" aria-label="Filtrar por entrenador">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className={`tab ${low(value) === low(o.key) ? 'active' : ''}`}
          onClick={() => onChange(o.key)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
