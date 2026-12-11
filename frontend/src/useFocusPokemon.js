import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Abre la bitácora de la URL (?log=<id>&p=<pokemon>) y resalta ese Pokémon unos segundos.
 * Se usa al llegar desde el Detalle de una leyenda. Devuelve el id del Pokémon resaltado.
 */
export default function useFocusPokemon(openLog, loadLog) {
  const [params, setParams] = useSearchParams();
  const logId = Number(params.get('log')) || null;
  const [focus, setFocus] = useState(null);

  useEffect(() => {
    if (!logId) return;
    loadLog(logId);
    setFocus(Number(params.get('p')) || null);
  }, [logId]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!focus && openLog?.id === logId;
  useEffect(() => {
    if (!ready) return;
    const scroll = setTimeout(() => {
      document.getElementById(`poke-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    const done = setTimeout(() => {
      setFocus(null);
      setParams({}, { replace: true }); // limpia la URL
    }, 4000);
    return () => { clearTimeout(scroll); clearTimeout(done); };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return focus;
}
