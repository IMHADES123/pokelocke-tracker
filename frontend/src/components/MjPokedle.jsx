// Pokédle: adivinar el Pokémon del día con pistas de tipo, generación, altura y peso.
import { useState } from 'react';
import { GAMES, POKEDLE_COLS, dailyPokemon, pokedleClues, pokedleGrid, loadState, saveState } from '../minijuegos';
import { TYPE_BY_KEY, textOn } from '../data/typeChart';
import { TYPE_ICON } from '../guiaUi';
import { artwork, sprite } from '../guia';
import { GuessInput } from './MjParts';
import { RivalDaily } from './MjResult';

const GAME = GAMES.pokedle;

function Clue({ c, type }) {
  const t = type && c.k ? TYPE_BY_KEY[c.k] : null;
  return (
    <div className={`mj-clue ${c.s}`} style={t && c.s === 'ok' ? { background: t.color, color: textOn(t.color) } : undefined}>
      {t && <span aria-hidden="true">{TYPE_ICON[c.k]}</span>}
      <span>{c.v}</span>
      {c.dir && <b className="mj-dir" aria-label={c.dir === '↑' ? 'es mayor' : 'es menor'}>{c.dir}</b>}
    </div>
  );
}

export default function MjPokedle({ g, day, me, mine, rival, onFinish }) {
  const answer = dailyPokemon(g, 'pokedle', day);
  const [local, setGuesses] = useState(() => loadState(me, 'pokedle', day)?.guesses || []);
  const guesses = mine?.detail?.guesses || local; // si ya jugó (aquí u otro dispositivo) manda lo guardado
  const won = guesses.includes(answer.id);
  const over = won || guesses.length >= GAME.tries || !!mine;


  const guess = (p) => {
    if (over || guesses.includes(p.id)) return;
    const next = [...guesses, p.id];
    setGuesses(next);
    saveState(me, 'pokedle', day, { guesses: next });
    const done = p.id === answer.id || next.length >= GAME.tries;
    if (done) onFinish({ game: 'pokedle', day, won: p.id === answer.id, attempts: next.length, score: p.id === answer.id ? GAME.tries + 1 - next.length : 0, detail: { guesses: next } });
  };

  return (
    <div className="mj-pokedle">
      <p className="mj-help">
        Adivina el Pokémon del día. Cada intento te dice si acertaste el tipo, la generación, la altura y el peso:
        <span className="mj-legend"><i className="ok" /> exacto <i className="near" /> cerca / otro lugar <i className="no" /> no</span>
        Tienes {GAME.tries} intentos.
      </p>

      {over ? (
        <div className={`mj-reveal ${won ? 'win' : 'lose'}`}>
          <img src={artwork(answer.id)} alt="" />
          <div>
            <strong>{won ? '¡Lo adivinaste!' : 'Era…'}</strong>
            <span className="mj-reveal-name">{answer.es}</span>
            <span className="muted">{won ? `En ${guesses.length} de ${GAME.tries} intentos` : 'Mañana hay otro'}</span>
          </div>
        </div>
      ) : (
        <div className="mj-tries-row">
          <GuessInput g={g} onGuess={guess} used={guesses} withSprite />
          <span className="mj-tries">{guesses.length}/{GAME.tries}</span>
        </div>
      )}

      <div className="mj-board">
        <div className="mj-row mj-row-head">
          <span>Pokémon</span>
          {POKEDLE_COLS.map((c) => <span key={c.k}>{c.label}</span>)}
        </div>
        {[...guesses].reverse().map((id, i) => {
          const p = g.pokemonById[id];
          const c = pokedleClues(p, answer);
          return (
            <div key={id} className={`mj-row${i === 0 && !mine ? ' new' : ''}${id === answer.id ? ' hit' : ''}`}>
              <div className="mj-clue mon">
                <img src={sprite(id)} alt="" />
                <span>{p.es}</span>
              </div>
              {POKEDLE_COLS.map((col) => <Clue key={col.k} c={c[col.k]} type={col.k.startsWith('t')} />)}
            </div>
          );
        })}
      </div>

      <RivalDaily rival={rival} showDetail={over} grid={(r) => pokedleGrid(g, answer, r.detail?.guesses || [])} />
    </div>
  );
}
