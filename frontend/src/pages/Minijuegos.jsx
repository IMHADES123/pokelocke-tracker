// Minijuegos: retos diarios (iguales para los dos) y juegos infinitos con récord, con marcador entre entrenadores.
import { useCallback, useEffect, useMemo, useState } from 'react';
import useOnSync from '../useOnSync';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import TrainerAvatar from '../components/TrainerAvatar';
import { useTrainers, shownName } from '../components/OwnerFilter';
import { getMinigames, saveMinigame } from '../api';
import { loadGuia } from '../guia';
import { myName } from '../session';
import {
  GAMES, DAILY_KEYS, ENDLESS_KEYS, dayKey, untilTomorrow, scoreboard, pruneStates, readPending, writePending,
} from '../minijuegos';
import { GameHead } from '../components/MjParts';
import MjPokedle from '../components/MjPokedle';
import { MjSiluetaDia, MjSilueta } from '../components/MjSilueta';
import MjQuiz from '../components/MjQuiz';
import './Minijuegos.css';

const low = (t) => (t || '').trim().toLowerCase();

const BLURB = {
  pokedle: 'Adivina el Pokémon del día con pistas de tipo, generación, altura y peso.',
  silueta_dia: 'Una silueta al día y solo 3 intentos. Cada fallo te da una pista.',
  silueta: 'Siluetas sin fin con 4 opciones. ¿Cuántos seguidos aguantas con 3 vidas?',
  quiz_tipos: '¿Qué es súper eficaz contra qué? Preguntas de la tabla de tipos con 3 vidas.',
};

function Countdown() {
  const [left, setLeft] = useState(() => untilTomorrow());
  useEffect(() => {
    const id = setInterval(() => setLeft(untilTomorrow()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="mj-countdown" title="Tiempo para los retos de mañana">⏳ Nuevos retos en <b>{left}</b></span>;
}

// Tablero "Hades vs Kore"
function Versus({ board, trainers }) {
  if (trainers.length < 2) return null;
  const [a, b] = trainers;
  const A = board.per[a.name], B = board.per[b.name];
  const rows = [
    { label: '🔥 Racha Pokédle', a: A.daily.pokedle.streak, b: B.daily.pokedle.streak },
    { label: '🔥 Racha Silueta', a: A.daily.silueta_dia.streak, b: B.daily.silueta_dia.streak },
    { label: '✅ Retos diarios ganados', a: A.daily.pokedle.won + A.daily.silueta_dia.won, b: B.daily.pokedle.won + B.daily.silueta_dia.won },
    { label: '🌑 Récord siluetas', a: A.endless.silueta.best, b: B.endless.silueta.best },
    { label: '⚔️ Récord quiz de tipos', a: A.endless.quiz_tipos.best, b: B.endless.quiz_tipos.best },
  ];
  const lead = A.duels === B.duels ? null : A.duels > B.duels ? a.name : b.name;
  return (
    <section className="mj-vs" style={{ '--ca': a.color || '#38bdf8', '--cb': b.color || '#f472b6' }}>
      <div className="mj-vs-top">
        <div className="mj-vs-side a">
          <TrainerAvatar name={a.name} className="mj-vs-av" />
          <strong>{shownName(a)}{lead === a.name && ' 👑'}</strong>
        </div>
        <div className="mj-vs-score">
          <span className="mj-vs-label">Duelos diarios</span>
          <span className="mj-vs-num"><b className="a">{A.duels}</b><i>–</i><b className="b">{B.duels}</b></span>
          {board.ties > 0 && <small>{board.ties} {board.ties === 1 ? 'empate' : 'empates'}</small>}
        </div>
        <div className="mj-vs-side b">
          <TrainerAvatar name={b.name} className="mj-vs-av" />
          <strong>{lead === b.name && '👑 '}{shownName(b)}</strong>
        </div>
      </div>
      <div className="mj-vs-rows">
        {rows.map((r) => {
          const total = r.a + r.b || 1;
          return (
            <div key={r.label} className="mj-vs-row">
              <b className={`a${r.a > r.b ? ' lead' : ''}`}>{r.a}</b>
              <div className="mj-vs-bar">
                <span className="mj-vs-row-label">{r.label}</span>
                <div className="mj-vs-track">
                  <i className="a" style={{ width: `${(r.a / total) * 100}%` }} />
                  <i className="b" style={{ width: `${(r.b / total) * 100}%` }} />
                </div>
              </div>
              <b className={`b${r.b > r.a ? ' lead' : ''}`}>{r.b}</b>
            </div>
          );
        })}
      </div>
      <p className="mj-vs-note muted">Un duelo es cada reto diario que jugaron los dos: gana quien lo adivinó en menos intentos.</p>
    </section>
  );
}

function StatusChip({ r, t }) {
  if (!r) return <span className="mj-chip pending">{t ? shownName(t) : 'Tú'}: por jugar</span>;
  return (
    <span className={`mj-chip ${r.won ? 'won' : 'lost'}`}>
      {t ? shownName(t) : 'Tú'}: {r.won ? `✅ en ${r.attempts}` : '❌'}
    </span>
  );
}

function GameCard({ game, onOpen, children, cta }) {
  return (
    <button type="button" className="mj-card" style={{ '--gc': game.color }} onClick={onOpen}>
      <span className="mj-card-bg" aria-hidden="true">{game.icon}</span>
      <span className="mj-card-icon" aria-hidden="true">{game.icon}</span>
      <span className="mj-card-title">{game.title}</span>
      <span className="mj-card-blurb">{BLURB[game.key]}</span>
      <span className="mj-card-status">{children}</span>
      <span className="mj-card-cta">{cta}</span>
    </button>
  );
}

export default function Minijuegos() {
  const [params, setParams] = useSearchParams();
  const open = params.get('j');
  const [g, setG] = useState(null);
  const [data, setData] = useState({ today: dayKey(), results: [] });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const trainers = useTrainers();
  const me = myName();

  const load = useCallback(() => getMinigames()
    .then((d) => { setData(d); setError(''); })
    .catch((e) => setError(e.message)), []);

  useOnSync(load);

  // Sube lo que quedó pendiente (se jugó sin internet) y luego carga
  useEffect(() => {
    loadGuia().then(setG).catch(() => setError('No se pudo cargar la lista de Pokémon.'));
    const pending = readPending().filter((p) => low(p.me) === low(me));
    (async () => {
      const left = readPending().filter((p) => low(p.me) !== low(me));
      for (const p of pending) {
        try { await saveMinigame(p.result); } catch (e) { if (e.offline) left.push(p); }
      }
      writePending(left);
      load();
    })();
  }, [load, me]);

  const today = data.today || dayKey();
  useEffect(() => { pruneStates(today); }, [today]);

  // Yo primero, luego el otro
  const ordered = useMemo(() => {
    const mine = trainers.filter((t) => low(t.name) === low(me));
    return [...mine, ...trainers.filter((t) => low(t.name) !== low(me))];
  }, [trainers, me]);
  const board = useMemo(() => scoreboard(data.results, ordered, today), [data.results, ordered, today]);
  const rivalT = ordered[1];
  const myStats = board.per[ordered[0]?.name];

  const mineToday = (game) => data.results.find((r) => r.game === game && r.day === today && low(r.trainer) === low(me)) || null;
  const rivalToday = (game) => ({
    t: rivalT,
    r: rivalT ? data.results.find((r) => r.game === game && r.day === today && low(r.trainer) === low(rivalT.name)) || null : null,
  });

  const finish = async (result) => {
    // se muestra al momento aunque el servidor tarde
    const local = { ...result, id: `local-${Date.now()}`, trainer: me, day: result.day || null, detail: result.detail || null };
    setData((d) => ({ ...d, results: [...d.results, local] }));
    try {
      const saved = await saveMinigame(result);
      setData((d) => ({ ...d, results: d.results.map((r) => (r.id === local.id ? saved : r)) }));
      setNotice('');
    } catch (e) {
      if (e.offline) {
        writePending([...readPending(), { me, result }]);
        setNotice('Sin conexión: tu partida se guardará cuando vuelva el internet.');
      } else {
        setNotice(e.message);
        if (/ya jugaste/i.test(e.message)) load();
      }
    }
  };

  const go = (key) => { setParams(key ? { j: key } : {}); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const game = GAMES[open];

  return (
    <>
      <Navbar />
      <main className="content mj-page">
        {error && <p className="error">{error}</p>}
        {data.missing && <p className="mj-warn">{data.missing}. Mientras tanto se puede jugar, pero no se guarda el marcador.</p>}
        {notice && <p className="mj-warn">{notice}</p>}

        {game && g ? (
          <section className="mj-game" style={{ '--gc': game.color }}>
            <GameHead game={game} onBack={() => go(null)}>
              {game.daily && <Countdown />}
            </GameHead>
            {open === 'pokedle' && (
              <MjPokedle key={today} g={g} day={today} me={me} mine={mineToday('pokedle')} rival={rivalToday('pokedle')} onFinish={finish} />
            )}
            {open === 'silueta_dia' && (
              <MjSiluetaDia key={today} g={g} day={today} me={me} mine={mineToday('silueta_dia')} rival={rivalToday('silueta_dia')} onFinish={finish} />
            )}
            {open === 'silueta' && <MjSilueta g={g} record={myStats?.endless.silueta.best || 0} onFinish={finish} />}
            {open === 'quiz_tipos' && <MjQuiz g={g} record={myStats?.endless.quiz_tipos.best || 0} onFinish={finish} />}
          </section>
        ) : game ? (
          <p className="muted">Cargando…</p>
        ) : (
          <>
            <header className="mj-hero">
              <div>
                <h2>Minijuegos</h2>
                <p>Retos del día iguales para los dos y juegos infinitos para romper récords.</p>
              </div>
              <Countdown />
            </header>

            {myStats && <Versus board={board} trainers={ordered} />}

            <h3 className="mj-section"><span>📅</span> Retos del día <small>{new Date(`${today}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</small></h3>
            <div className="mj-cards">
              {DAILY_KEYS.map((k) => {
                const mine = mineToday(k);
                const st = myStats?.daily[k];
                return (
                  <GameCard key={k} game={GAMES[k]} onOpen={() => go(k)} cta={mine ? 'Ver resultado' : '¡Jugar!'}>
                    <StatusChip r={mine} />
                    {rivalT && <StatusChip r={rivalToday(k).r} t={rivalT} />}
                    {st?.streak > 0 && <span className="mj-chip streak">🔥 {st.streak} {st.streak === 1 ? 'día' : 'días'}</span>}
                  </GameCard>
                );
              })}
            </div>

            <h3 className="mj-section"><span>♾️</span> Siempre disponibles</h3>
            <div className="mj-cards">
              {ENDLESS_KEYS.map((k) => (
                <GameCard key={k} game={GAMES[k]} onOpen={() => go(k)} cta="¡Jugar!">
                  {ordered.map((t) => (
                    <span key={t.name} className="mj-chip rec" style={{ '--tc': t.color }}>
                      🏅 {shownName(t)}: {board.per[t.name]?.endless[k].best || 0}
                    </span>
                  ))}
                </GameCard>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
