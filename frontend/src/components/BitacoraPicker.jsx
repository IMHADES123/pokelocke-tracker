import { useState } from 'react';

// Lista de los Pokémon (vivos y muertos) de tu bitácora en este locke, con buscador por apodo o especie.
// Al elegir uno se llenan los datos del campeón. Los que ya están en el Hall de la Fama salen desactivados.
export default function BitacoraPicker({ pokemon, taken = [], selected, onPick }) {
  const [q, setQ] = useState('');

  if (pokemon === null) return <p className="form-msg">Cargando tu bitácora...</p>;
  if (!pokemon.length) {
    return (
      <p className="form-msg">
        No tienes Pokémon en la bitácora de este locke. Escribe los datos a mano.
      </p>
    );
  }

  const key = (p) => `${p.evo_line || p.species}|${p.nickname}`.toLowerCase();
  const inHall = new Set(taken.map(key));
  const text = q.trim().toLowerCase();
  const shown = pokemon
    .filter((p) => !text || p.nickname.toLowerCase().includes(text) || p.species.toLowerCase().includes(text))
    .sort((a, b) => a.is_dead - b.is_dead || (b.score || 0) - (a.score || 0));

  return (
    <div className="picker">
      <span className="picker-label">📒 Elegir de tu bitácora</span>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por nombre o especie..."
      />
      <div className="picker-list">
        {shown.length === 0 && <p className="form-msg">Ninguno coincide con "{q}".</p>}
        {shown.map((p) => {
          const used = inHall.has(key(p));
          return (
            <button
              key={p.id}
              type="button"
              className={`picker-item${p.is_dead ? ' dead' : ''}${selected === p.id ? ' active' : ''}`}
              style={p.type1_color ? { '--c1': p.type1_color, '--c2': p.type2_color || p.type1_color } : undefined}
              disabled={used}
              onClick={() => onPick(p)}
              title={used ? 'Ya está en el Hall de la Fama' : `Elegir a ${p.nickname}`}
            >
              {p.image_url ? <img src={p.image_url} alt={p.species} loading="lazy" /> : <span className="picker-noimg">?</span>}
              <span className="picker-text">
                <strong>{p.shiny ? '✨ ' : ''}{p.nickname}</strong>
                <span className="muted">{p.species}</span>
                {p.type1 && (
                  <span className="picker-types">
                    <span style={{ background: p.type1_color }}>{p.type1}</span>
                    {p.type2 && <span style={{ background: p.type2_color }}>{p.type2}</span>}
                  </span>
                )}
              </span>
              <span className={`picker-tag ${used ? 'hall' : p.is_dead ? 'dead' : 'alive'}`}>
                {used ? '🏆 En el Hall' : p.is_dead ? '💀 Muerto' : '💚 Vivo'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
