import { useEffect, useState } from 'react';
import * as api from '../api';
import Navbar from '../components/Navbar';
import ScoreCard from '../components/ScoreCard';
import PokemonList from '../components/PokemonList';
import LivesBadge from '../components/LivesBadge';
import DuelBattles from '../components/DuelBattles';
import OwnerFilter, { passes } from '../components/OwnerFilter';

const noop = () => { };

export default function Historial() {
  const [logs, setLogs] = useState([]);
  const [openLog, setOpenLog] = useState(null);
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('all');

  useEffect(() => {
    api.getScoreLogs()
      .then((l) => setLogs(l.filter((x) => x.locke_status !== 'en_curso')))
      .catch((e) => setError(e.message));
  }, []);

  const toggle = (id) => {
    if (openLog?.id === id) return setOpenLog(null);
    api.getScoreLog(id).then(setOpenLog).catch((e) => setError(e.message));
  };

  const shown = logs.filter((l) => passes(owner, l.trainer));

  return (
    <>
      <Navbar />
      <main className="content">
        <div className="admin-title">
          <h2>Historial de bitácoras</h2>
        </div>
        <OwnerFilter value={owner} onChange={setOwner} />
        {error && <p className="error" style={{ padding: 0 }}>⚠ {error}</p>}

        <div className="admin-list">
          {shown.length === 0 && (
            <p className="muted">
              Aún no hay bitácoras finalizadas. Aparecen aquí cuando marcas su locke
              como Ganado o Perdido.
            </p>
          )}

          {shown.map((l) => {
            const isOpen = openLog?.id === l.id;
            return (
              <div key={l.id} className={`admin-block ${isOpen ? 'selected' : ''}`}>
                <div className="admin-item-row">
                  <div>
                    <strong>{l.name}</strong>
                    <p className="muted">
                      Locke: {l.locke_name} · Entrenador: {l.trainer} ·{' '}
                      {l.locke_status === 'ganado' ? 'Ganado' : 'Perdido'} ·{' '}
                      {l.total - l.dead} vivos · {l.dead} muertos
                    </p>
                    <LivesBadge series={l.series} />
                  </div>
                  <button className="toggle-btn" onClick={() => toggle(l.id)}>
                    Pokémon {isOpen ? '▲' : '▼'}
                  </button>
                </div>

                {isOpen && (
                  <div className="admin-panel">
                    {openLog.trainer2 && <DuelBattles lockeId={openLog.locke_id} />}
                    <PokemonList
                      items={openLog.pokemon}
                      empty="Esta bitácora no tiene Pokémon."
                      render={(p) => (
                        <ScoreCard
                          key={p.id}
                          p={p}
                          readOnly
                          onStat={noop}
                          onEdit={noop}
                          onDead={noop}
                          onEvolve={noop}
                        />
                      )}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </>
  );
}