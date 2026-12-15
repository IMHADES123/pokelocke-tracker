// Tus bitácoras en curso y sus Pokémon (para la Guía y la Tabla de tipos)
import { useEffect, useState } from 'react';
import { getScoreLogs, getScoreLog } from './api';
import { isMine } from './session';

export default function useMyTeam() {
  const [logs, setLogs] = useState([]);
  const [sel, setSel] = useState(null);
  const [teams, setTeams] = useState({});

  useEffect(() => {
    getScoreLogs()
      .then((all) => {
        const mine = all.filter((l) => l.locke_status === 'en_curso' && isMine(l.trainer));
        setLogs(mine);
        if (mine.length) setSel(mine[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!sel || teams[sel]) return;
    getScoreLog(sel).then((log) => setTeams((t) => ({ ...t, [sel]: log.pokemon || [] }))).catch(() => {});
  }, [sel, teams]);

  // Vivos, del de más puntaje al de menos
  const alive = teams[sel]
    ? teams[sel].filter((p) => !p.is_dead).sort((a, b) => b.score - a.score)
    : null;
  return { logs, sel, setSel, alive };
}
