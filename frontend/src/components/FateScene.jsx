import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './FateScene.css';

// Escenas a pantalla completa al confirmar una muerte o un revivir en la bitácora:
//  - death:  Giratina sale de un portal del Mundo Distorsión y se lleva al Pokémon.
//  - revive: Ho-Oh lo cubre con su fuego sagrado y el Pokémon recupera su color.
// Se cierran solas; tocar "Continuar" / "Saltar" las termina antes. Sin animaciones (prefers-reduced-motion) no se muestran.
const ART = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';
const GIRATINA = `${ART}/10007.png`; // Forma Origen
const HO_OH = `${ART}/250.png`;
const ACT_MS = { death: 3400, revive: 3000 };
const END_MS = 2800;

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const hide = (e) => { e.currentTarget.style.visibility = 'hidden'; };

const FEATHERS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#f472b6'];

export default function FateScene({ kind, pokemon, onDone }) {
  const [phase, setPhase] = useState('act'); // act | end
  const skip = reduced();

  useEffect(() => {
    if (skip) { onDone(); return undefined; }
    const t = setTimeout(phase === 'act' ? () => setPhase('end') : onDone, phase === 'act' ? ACT_MS[kind] : END_MS);
    return () => clearTimeout(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (skip) return null;
  const name = pokemon.nickname;
  const death = kind === 'death';

  return createPortal(
    <div className={`fate-scene ${kind} ${phase}`} role="dialog" aria-modal="true"
      aria-label={death ? `${name} murió` : `${name} revivió`}>
      {death ? (
        <>
          <span className="fate-portal" aria-hidden="true" />
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className="fate-wisp" style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i % 5) * 0.35}s` }} aria-hidden="true" />
          ))}
          <img className="fate-legend giratina" src={GIRATINA} alt="" aria-hidden="true" onError={hide} />
        </>
      ) : (
        <>
          <span className="fate-rays" aria-hidden="true" />
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className="fate-feather" aria-hidden="true"
              style={{ '--x': `${(i * 53) % 100}%`, '--d': `${(i % 6) * 0.3}s`, '--c': FEATHERS[i % FEATHERS.length] }} />
          ))}
          <img className="fate-legend hooh" src={HO_OH} alt="" aria-hidden="true" onError={hide} />
        </>
      )}

      <div className="fate-stage">
        {!death && <span className="fate-fire" aria-hidden="true" />}
        {pokemon.image_url && <img className="fate-poke" src={pokemon.image_url} alt={pokemon.species} onError={hide} />}
        {death && phase === 'end' && <span className="fate-grave" aria-hidden="true">💀</span>}
        {!death && phase === 'end' && Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="fate-star" style={{ '--a': `${i * 36}deg`, '--d': `${(i % 3) * 0.08}s` }} aria-hidden="true">✦</span>
        ))}
        <span className="fate-flash" aria-hidden="true" />
      </div>

      <div className="fate-box" aria-live="polite">
        {death && phase === 'act' && <p>¡Oh, no! ¡<strong>Giratina</strong> se está llevando a <strong>{name}</strong> al Mundo Distorsión!</p>}
        {death && phase === 'end' && <p><strong>{name}</strong> ya no está con nosotros… descansa en paz. 🕯️</p>}
        {!death && phase === 'act' && <p>¡<strong>Ho-Oh</strong> extiende sus alas sobre <strong>{name}</strong>!</p>}
        {!death && phase === 'end' && <p>¡El fuego sagrado funcionó! ¡<strong>{name}</strong> ha vuelto a la vida! 💚</p>}
        <div className="fate-actions">
          <button type="button" className="fate-btn" onClick={onDone}>{phase === 'end' ? 'Continuar' : 'Saltar'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
