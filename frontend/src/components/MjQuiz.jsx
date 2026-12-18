// Quiz de tipos: preguntas de la tabla de tipos hasta perder las 3 vidas.
import { useEffect, useRef, useState } from 'react';
import { GAMES, makeQuestion } from '../minijuegos';
import { TYPE_BY_KEY, textOn } from '../data/typeChart';
import { TYPE_ICON } from '../guiaUi';
import { sprite } from '../guia';
import { Pill } from './GuiaParts';
import { Hearts } from './MjParts';

const GAME = GAMES.quiz_tipos;

function Question({ q }) {
  return (
    <div className="mj-q">
      {q.mon && <img className="mj-q-mon" src={sprite(q.mon.id)} alt="" />}
      <p className="mj-q-text">
        {q.atkType ? (
          <>
            ¿Cuánto daño hace un ataque <Pill k={q.atkType} icon solid /> contra{' '}
            {q.mon ? <strong>{q.mon.es}</strong> : null}
            {q.target.map((k) => <Pill key={k} k={k} icon solid />)}?
          </>
        ) : (
          <>{q.text} {q.target.map((k) => <Pill key={k} k={k} icon solid />)}?</>
        )}
      </p>
    </div>
  );
}

export default function MjQuiz({ g, record, onFinish }) {
  const [q, setQ] = useState(() => makeQuestion(g));
  const [picked, setPicked] = useState(null);
  const [lives, setLives] = useState(GAME.lives);
  const [score, setScore] = useState(0);
  const [asked, setAsked] = useState(0);
  const [over, setOver] = useState(false);
  const [base, setBase] = useState(record); // récord al empezar (para avisar si lo rompe)
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const restart = () => {
    setBase(record); setQ(makeQuestion(g)); setPicked(null); setLives(GAME.lives); setScore(0); setAsked(0); setOver(false);
  };

  const nextQ = (livesLeft, total, finalScore) => {
    if (livesLeft <= 0) {
      setOver(true);
      if (finalScore > 0) onFinish({ game: 'quiz_tipos', won: false, attempts: Math.min(50, total), score: finalScore });
      return;
    }
    setQ(makeQuestion(g));
    setPicked(null);
  };

  const answer = (o) => {
    if (picked) return;
    setPicked(o.k);
    const ok = o.k === q.answer;
    const s = score + (ok ? 1 : 0);
    const l = lives - (ok ? 0 : 1);
    setScore(s); setLives(l); setAsked(asked + 1);
    // si acierta avanza solo; si falla, deja leer la explicación
    if (ok) timer.current = setTimeout(() => nextQ(l, asked + 1, s), 900);
  };

  const ok = picked && picked === q.answer;

  return (
    <div className="mj-quiz">
      <div className="mj-statusbar">
        <span className="mj-score">Aciertos <strong>{score}</strong></span>
        <span className="mj-record">🏅 Récord {Math.max(record, score)}</span>
        <Hearts left={lives} total={GAME.lives} />
      </div>

      {over ? (
        <div className="mj-over">
          <strong>{score > base && score > 0 ? '🎉 ¡Nuevo récord!' : '¡Se acabaron las vidas!'}</strong>
          <span>Contestaste bien <b>{score}</b> de {asked} preguntas.</span>
          <button type="button" className="mj-btn" style={{ '--gc': GAME.color }} onClick={restart}>Jugar otra vez</button>
        </div>
      ) : (
        <>
          <Question q={q} />
          <div className={`mj-options${q.opts[0].type ? ' types' : ''}`}>
            {q.opts.map((o) => {
              const t = o.type && TYPE_BY_KEY[o.type];
              const state = !picked ? '' : o.k === q.answer ? 'ok' : o.k === picked ? 'no' : 'dim';
              return (
                <button
                  key={o.k}
                  type="button"
                  className={`mj-opt ${state}${t ? ' typed' : ' mult'}`}
                  style={t ? { '--tc': t.color, color: textOn(t.color) } : undefined}
                  disabled={!!picked}
                  onClick={() => answer(o)}
                >
                  {t && <span aria-hidden="true">{TYPE_ICON[o.type]}</span>} {o.label}
                </button>
              );
            })}
          </div>
          {picked && (
            <div className={`mj-why ${ok ? 'ok' : 'no'}`}>
              <strong>{ok ? '¡Correcto!' : 'Casi…'}</strong> {q.why}
              {!ok && (
                <button type="button" className="mj-btn" style={{ '--gc': GAME.color }} onClick={() => nextQ(lives, asked, score)}>
                  {lives > 0 ? 'Siguiente →' : 'Ver resultado'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
