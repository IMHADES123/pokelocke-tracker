import { useEffect, useMemo, useState } from 'react';
import './PokemonList.css';

const PAGE = 20;

const SORTS = {
  score: { label: 'Más puntos', icon: '🏆', color: '#eab308', fn: (a, b) => b.score - a.score },
  kills: { label: 'Más kills', icon: '⚔️', color: '#ef4444', fn: (a, b) => b.kills - a.kills },
  mvps: { label: 'Más MVP', icon: '⭐', color: '#f59e0b', fn: (a, b) => b.mvps - a.mvps || b.score - a.score },
  name: { label: 'Nombre', icon: '🔤', color: '#a855f7', fn: (a, b) => a.nickname.localeCompare(b.nickname) },
  recent: { label: 'Recientes', icon: '🆕', color: '#22c55e', fn: (a, b) => b.id - a.id },
};

const typesOf = (p) => [p.type1, p.type2].filter(Boolean);

// focusId: Pokémon que debe quedar a la vista (al llegar desde Leyendas)
// noun: cómo se cuentan en la pastilla ("vivos", "caídos"…)
export default function PokemonList({ items, render, empty, focusId, noun = 'Pokémon' }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('score');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(PAGE);

  // Tipos presentes en la lista (con su color), del más común al menos
  const types = useMemo(() => {
    const map = new Map();
    for (const p of items) {
      [[p.type1, p.type1_color], [p.type2, p.type2_color]].forEach(([n, c]) => {
        if (!n) return;
        const t = map.get(n) || { name: n, color: c || '#64748b', n: 0 };
        t.n += 1;
        map.set(n, t);
      });
    }
    return [...map.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [items]);

  const activeType = types.some((t) => t.name === type) ? type : '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((p) =>
        !q || p.nickname.toLowerCase().includes(q) || p.species.toLowerCase().includes(q))
      .filter((p) => !activeType || typesOf(p).includes(activeType))
      .sort(SORTS[sort].fn);
  }, [items, query, sort, activeType]);

  // Si el Pokémon buscado quedó fuera (búsqueda, tipo o "Ver más"), se muestra
  useEffect(() => {
    if (!focusId) return;
    const all = [...items].sort(SORTS[sort].fn);
    const i = all.findIndex((p) => p.id === focusId);
    if (i < 0) return;
    setQuery('');
    setType('');
    setLimit((l) => Math.max(l, Math.ceil((i + 1) / PAGE) * PAGE));
  }, [focusId, items]); // eslint-disable-line react-hooks/exhaustive-deps

  if (items.length === 0) return <p className="muted">{empty}</p>;

  const visible = filtered.slice(0, limit);
  const filtering = query.trim() || activeType;

  return (
    <>
      {items.length > 6 && (
        <div className="pl-tools">
          <label className="pl-search">
            <span className="pl-search-icon" aria-hidden="true">🔍</span>
            <input
              placeholder="Buscar por apodo o especie..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
            />
            {query && (
              <button type="button" className="pl-clear" onClick={() => setQuery('')} aria-label="Borrar búsqueda">✕</button>
            )}
            <span className="pl-count">
              {filtering ? `${filtered.length} de ${items.length}` : `${items.length} ${noun}`}
            </span>
          </label>

          <div className="pl-chips" role="group" aria-label="Ordenar">
            {Object.entries(SORTS).map(([k, v]) => (
              <button
                key={k}
                type="button"
                className={`pl-chip${sort === k ? ' on' : ''}`}
                style={{ '--c': v.color }}
                aria-pressed={sort === k}
                onClick={() => setSort(k)}
              >
                <span aria-hidden="true">{v.icon}</span> {v.label}
              </button>
            ))}
          </div>

          {types.length > 1 && (
            <div className="pl-chips pl-types" role="group" aria-label="Filtrar por tipo">
              <button
                type="button"
                className={`pl-chip${!activeType ? ' on' : ''}`}
                style={{ '--c': '#94a3b8' }}
                aria-pressed={!activeType}
                onClick={() => { setType(''); setLimit(PAGE); }}
              >
                Todos
              </button>
              {types.map((t) => (
                <button
                  key={t.name}
                  type="button"
                  className={`pl-chip pl-type${activeType === t.name ? ' on' : ''}`}
                  style={{ '--c': t.color }}
                  aria-pressed={activeType === t.name}
                  onClick={() => { setType(activeType === t.name ? '' : t.name); setLimit(PAGE); }}
                >
                  {t.name} <span className="pl-n">{t.n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 && <p className="muted">Sin resultados.</p>}
      <div className="grid">{visible.map(render)}</div>

      {filtered.length > limit && (
        <button className="btn-ghost list-more" onClick={() => setLimit(limit + PAGE)}>
          Ver más ({filtered.length - limit} restantes)
        </button>
      )}
    </>
  );
}
