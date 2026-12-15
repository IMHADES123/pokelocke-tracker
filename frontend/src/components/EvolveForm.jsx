import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchEvolutions, fetchPokemonInfo, prettyName } from '../pokeapi';
import './EvolveScene.css';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const EVOLVE_MS = 5200; // lo que dura el destello antes de revelar la evolución

// Escena de evolución como en los juegos: siluetas que se alternan cada vez más rápido, destello y revelación.
// "Detener" la cancela (como apretar B); al terminar se guarda con "¡Genial!" o solo a los pocos segundos.
function EvolveScene({ pokemon, from, to, toName, onDone, onStop }) {
  const [phase, setPhase] = useState(reduced() ? 'done' : 'evolving'); // evolving | done | stopped
  useEffect(() => {
    if (phase === 'evolving') {
      const t = setTimeout(() => setPhase('done'), EVOLVE_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'done') {
      const t = setTimeout(onDone, 3800);
      return () => clearTimeout(t);
    }
    const t = setTimeout(onStop, 2200);
    return () => clearTimeout(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div className={`evo-scene ${phase}`} role="dialog" aria-modal="true" aria-label="Evolución">
      <div className="evo-rays" aria-hidden="true" />
      <div className="evo-stage">
        {phase !== 'done' && <img className="evo-from" src={from} alt={pokemon.species} />}
        {phase === 'evolving' && <img className="evo-to" src={to} alt="" aria-hidden="true" />}
        {phase === 'done' && <img className="evo-new" src={to} alt={toName} />}
        {phase === 'done' && Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="evo-star" style={{ '--a': `${i * 30}deg`, '--d': `${(i % 3) * 0.08}s` }} aria-hidden="true">✦</span>
        ))}
        <span className="evo-flash" aria-hidden="true" />
      </div>
      <div className="evo-box" aria-live="polite">
        {phase === 'evolving' && <p>¿Qué? ¡<strong>{pokemon.nickname}</strong> está evolucionando!</p>}
        {phase === 'done' && <p>¡Enhorabuena! ¡Tu <strong>{pokemon.nickname}</strong> ha evolucionado a <strong>{toName}</strong>!</p>}
        {phase === 'stopped' && <p>¿Eh? ¡<strong>{pokemon.nickname}</strong> no ha evolucionado!</p>}
        <div className="evo-actions">
          {phase === 'evolving' && <button type="button" className="evo-btn stop" onClick={() => setPhase('stopped')}>✋ Detener</button>}
          {phase === 'done' && <button type="button" className="evo-btn ok" onClick={onDone}>¡Genial! ✨</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function EvolveForm({ pokemon, pokemonTypes, onSave, onCancel }) {
  const [options, setOptions] = useState(null); // null = cargando
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [noNet, setNoNet] = useState(false); // sin internet: se escribe la evolución a mano
  const [manual, setManual] = useState('');
  const [scene, setScene] = useState(null); // { body, to, toName } mientras se ve la animación

  const [art, setArt] = useState({}); // imagen de cada opción

  useEffect(() => {
    fetchEvolutions(pokemon.species)
      .then((list) => {
        setOptions(list);
        list.forEach((n) => fetchPokemonInfo(n, { gender: pokemon.gender })
          .then((info) => setArt((a) => ({ ...a, [n]: (pokemon.shiny ? info.shinyImage : info.image) || info.image })))
          .catch(() => {}));
      })
      .catch((e) => {
        if (e instanceof TypeError) setNoNet(true);
        else setError(e.message);
        setOptions([]);
      });
  }, [pokemon.species, pokemon.shiny, pokemon.gender]);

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
      const body = {
        species: prettyName(name),
        image_url: (pokemon.shiny ? info.shinyImage : info.image) || pokemon.image_url,
        type1_id: typeId(info.types[0]),
        type2_id: info.types[1] ? typeId(info.types[1]) : null,
      };
      // Sin imagen de antes o de después no hay animación: se guarda directo
      if (pokemon.image_url && body.image_url) setScene({ body, to: body.image_url, toName: body.species });
      else await onSave(body);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  const finish = async () => {
    const { body } = scene;
    setScene(null);
    try {
      await onSave(body);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  const stop = () => { setScene(null); setSaving(false); };

  return (
    <div className="form">
      {scene && (
        <EvolveScene pokemon={pokemon} from={pokemon.image_url} to={scene.to} toName={scene.toName}
          onDone={finish} onStop={stop} />
      )}
      <div className="evo-current">
        {pokemon.image_url && <img src={pokemon.image_url} alt="" />}
        <p><strong>{pokemon.nickname}</strong> ({pokemon.species}) puede evolucionar a:</p>
      </div>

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

      {options?.length > 0 && (
        <div className="evo-options">
          {options.map((name) => (
            <button key={name} type="button" className="evo-option" disabled={saving} onClick={() => evolve(name)}>
              <span className="evo-option-art">
                {art[name] ? <img src={art[name]} alt="" /> : <span className="evo-option-q">?</span>}
              </span>
              <strong>{prettyName(name)}</strong>
              <span className="evo-option-go">{saving ? 'Evolucionando…' : '🧬 Evolucionar'}</span>
            </button>
          ))}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}