import { useEffect, useState } from 'react';
import { fetchEvolutions, fetchPokemonInfo, prettyName } from '../pokeapi';

export default function EvolveForm({ pokemon, pokemonTypes, onSave, onCancel }) {
  const [options, setOptions] = useState(null); // null = cargando
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [noNet, setNoNet] = useState(false); // sin internet: se escribe la evolución a mano
  const [manual, setManual] = useState('');

  useEffect(() => {
    fetchEvolutions(pokemon.species)
      .then(setOptions)
      .catch((e) => {
        if (e instanceof TypeError) setNoNet(true);
        else setError(e.message);
        setOptions([]);
      });
  }, [pokemon.species]);

  const typeId = (name) =>
    pokemonTypes.find((t) => t.name.toLowerCase() === name)?.id || null;

  const evolve = async (name) => {
    setSaving(true);
    setError('');
    if (noNet) {
      // Se guarda solo la especie; imagen y tipos se completan con PokéAPI al sincronizar
      try {
        await onSave({ species: name.trim(), image_url: null, type1_id: null, type2_id: null,
          shiny: pokemon.shiny, gender: pokemon.gender, _fill: true });
      } catch (e) {
        setError(e.message);
        setSaving(false);
      }
      return;
    }
    try {
      const info = await fetchPokemonInfo(name, { gender: pokemon.gender });
      await onSave({
        species: prettyName(name),
        image_url: (pokemon.shiny ? info.shinyImage : info.image) || pokemon.image_url,
        type1_id: typeId(info.types[0]),
        type2_id: info.types[1] ? typeId(info.types[1]) : null,
      });
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div className="form">
      <p>
        <strong>{pokemon.nickname}</strong> ({pokemon.species}) puede evolucionar a:
      </p>

      {options === null && <p className="muted">Buscando evoluciones...</p>}
      {noNet && (
        <form
          className="form"
          onSubmit={(e) => { e.preventDefault(); if (manual.trim()) evolve(manual); }}
        >
          <p className="muted">
            📴 Sin internet no puedo buscar sus evoluciones. Escribe a qué evolucionó (en inglés);
            la imagen y los tipos se completan solos al volver la conexión.
          </p>
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ivysaur" required />
          <button className="btn-primary" disabled={saving}>
            {saving ? 'Evolucionando...' : 'Evolucionar'}
          </button>
        </form>
      )}
      {options?.length === 0 && !error && !noNet && (
        <p className="muted">{pokemon.species} no tiene más evoluciones.</p>
      )}
      {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

      {options?.map((name) => (
        <button key={name} className="btn-primary" disabled={saving} onClick={() => evolve(name)}>
          {saving ? 'Evolucionando...' : `Evolucionar a ${prettyName(name)}`}
        </button>
      ))}

      <div className="form-actions">
        <button className="btn-ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}