// ¿Quién es ese Pokémon?: silueta del día (3 intentos, escribiendo) y modo infinito (4 opciones, 3 vidas).
import { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES, dailyPokemon, loadState, saveState, pick, shuffle, readGens, writeGens, siluetaGrid } from '../minijuegos';
import { TYPE_BY_KEY } from '../data/typeChart';
import { Pill } from './GuiaParts';
import { GuessInput, Silhouette, Hearts, GenFilter } from './MjParts';
import { RivalDaily } from './MjResult';
import { artwork } from '../guia';

const DAILY = GAMES.silueta_dia;
const ENDLESS = GAMES.silueta;


// ---- Reto del día
export function MjSiluetaDia({ g, day, me, mine, rival, onFinish }) {
  const answer = dailyPokemon(g, 'silueta_dia', day);
  const [local, setGuesses] = useState(() => loadState(me, 'silueta_dia', day)?.guesses || []);
  const guesses = mine?.detail?.guesses || local;
  const [shake, setShake] = useState(false);
  const won = guesses.includes(answer.id);
  const over = won || guesses.length >= DAILY.tries || !!mine;
  const wrong = guesses.filter((id) => id !== answer.id).length;


  const guess = (p) => {
    if (over) return;
    const next = [...guesses, p.id];
    setGuesses(next);
    saveState(me, 'silueta_dia', day, { guesses: next });
    if (p.id !== answer.id) { setShake(true); setTimeout(() => setShake(false), 500); }
    const hit = p.id === answer.id;
    if (hit || next.length >= DAILY.tries)
      onFinish({ game: 'silueta_dia', day, won: hit, attempts: next.length, score: hit ? DAILY.tries + 1 - next.length : 0, detail: { guesses: next } });
  };

  return (
    <div className="mj-silgame">
      <div className="mj-stage" style={{ '--gc': DAILY.color }}>
        <Silhouette id={answer.id} revealed={over} wrong={shake} />
        {over && (
          <div className={`mj-banner ${won ? 'win' : 'lose'}`}>
            {won ? '¡Es' : 'Era'} <strong>{answer.es}</strong>{won ? '!' : ''}
          </div>
        )}
      </div>

      {!over && (
        <>
          <div className="mj-tries-row">
            <GuessInput g={g} onGuess={guess} used={guesses} placeholder="¿Quién es ese Pokémon?" />
            <span className="mj-tries">{guesses.length}/{DAILY.tries}</span>
          </div>
          <div className="mj-hints">
            <span className={`mj-hint${wrong >= 1 ? ' on' : ''}`}>
              <b>Pista 1</b>
              {wrong >= 1 ? <span className="mj-hint-types">{answer.t.map((k) => <Pill key={k} k={k} icon solid small />)}</span> : 'Tipo (al fallar 1)'}
            </span>
            <span className={`mj-hint${wrong >= 2 ? ' on' : ''}`}>
              <b>Pista 2</b>
              {wrong >= 2 ? `Gen ${answer.g} · empieza con “${answer.es[0]}”` : 'Generación e inicial (al fallar 2)'}
            </span>
          </div>
        </>
      )}

      {guesses.length > 0 && (
        <div className="mj-chips-row">
          {guesses.map((id) => (
            <span key={id} className={`mj-try ${id === answer.id ? 'ok' : 'no'}`}>
              {id === answer.id ? '✅' : '❌'} {g.pokemonById[id].es}
            </span>
          ))}
        </div>
      )}

      <RivalDaily rival={rival} showDetail={over} grid={siluetaGrid} />
    </div>
  );
}

// ---- Modo infinito
function newRound(pool, seen) {
  const fresh = pool.filter((p) => !seen.has(p.id));
  const answer = pick(fresh.length ? fresh : pool);
  // opciones parecidas cuando se puede: comparten un tipo
  const similar = shuffle(pool.filter((p) => p.id !== answer.id && p.t.some((t) => answer.t.includes(t)))).slice(0, 2);
  const others = shuffle(pool.filter((p) => p.id !== answer.id && !similar.includes(p))).slice(0, 3 - similar.length);
  return { answer, opts: shuffle([answer, ...similar, ...others]) };
}

export function MjSilueta({ g, record, onFinish }) {
  const [gens, setGens] = useState(readGens);
  const pool = useMemo(() => g.pokemon.filter((p) => !gens.length || gens.includes(p.g)), [g, gens]);
  const seen = useRef(new Set());
  const [round, setRound] = useState(() => newRound(pool, new Set()));
  const [picked, setPicked] = useState(null);
  const [lives, setLives] = useState(ENDLESS.lives);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [base, setBase] = useState(record); // récord al empezar (para avisar si lo rompe)
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  // precarga la imagen de la siguiente ronda para que no se vea vacía
  const next = useRef(null);
  useEffect(() => {
    next.current = newRound(pool, new Set([...seen.current, round.answer.id]));
    const img = new Image();
    img.src = artwork(next.current.answer.id);
  }, [round, pool]);

  const restart = (newGens = gens) => {
    clearTimeout(timer.current);
    seen.current = new Set();
    const p = g.pokemon.filter((x) => !newGens.length || newGens.includes(x.g));
    setRound(newRound(p, seen.current));
    setBase(record); setPicked(null); setLives(ENDLESS.lives); setScore(0); setOver(false);
  };

  const changeGens = (v) => { setGens(v); writeGens(v); restart(v); };

  const answer = (p) => {
    if (picked) return;
    setPicked(p.id);
    seen.current.add(round.answer.id);
    const ok = p.id === round.answer.id;
    const newScore = score + (ok ? 1 : 0);
    const newLives = lives - (ok ? 0 : 1);
    setScore(newScore);
    setLives(newLives);
    timer.current = setTimeout(() => {
      if (newLives <= 0) {
        setOver(true);
        if (newScore > 0) onFinish({ game: 'silueta', won: false, attempts: Math.min(50, newScore + ENDLESS.lives), score: newScore, detail: { gens } });
        return;
      }
      setRound(next.current || newRound(pool, seen.current));
      setPicked(null);
    }, ok ? 1100 : 1700);
  };

  const isNewRecord = over && score > 0 && score > base;

  return (
    <div className="mj-silgame">
      <GenFilter value={gens} onChange={changeGens} />
      <div className="mj-statusbar">
        <span className="mj-score">Racha <strong>{score}</strong></span>
        <span className="mj-record">🏅 Récord {Math.max(record, score)}</span>
        <Hearts left={lives} total={ENDLESS.lives} />
      </div>

      <div className="mj-stage" style={{ '--gc': ENDLESS.color }}>
        <Silhouette id={round.answer.id} revealed={!!picked} wrong={picked && picked !== round.answer.id} />
        {picked && (
          <div className={`mj-banner ${picked === round.answer.id ? 'win' : 'lose'}`}>
            {picked === round.answer.id ? '¡Es' : 'Era'} <strong>{round.answer.es}</strong>{picked === round.answer.id ? '!' : ''}
          </div>
        )}
      </div>

      {over ? (
        <div className="mj-over">
          <strong>{isNewRecord ? '🎉 ¡Nuevo récord!' : '¡Se acabaron las vidas!'}</strong>
          <span>Adivinaste <b>{score}</b> {score === 1 ? 'Pokémon' : 'Pokémon'} seguidos.</span>
          <button type="button" className="mj-btn" style={{ '--gc': ENDLESS.color }} onClick={() => restart()}>Jugar otra vez</button>
        </div>
      ) : (
        <div className="mj-options">
          {round.opts.map((p) => {
            const state = !picked ? '' : p.id === round.answer.id ? 'ok' : p.id === picked ? 'no' : 'dim';
            return (
              <button key={p.id} type="button" className={`mj-opt ${state}`} disabled={!!picked} onClick={() => answer(p)}>
                {p.es}
                {picked && p.id === round.answer.id && (
                  <small>{p.t.map((k) => TYPE_BY_KEY[k].label).join(' / ')}</small>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
