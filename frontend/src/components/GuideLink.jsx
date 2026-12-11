import { Link } from 'react-router-dom';
import useOnline from '../useOnline';

// Botón "Consultar info": abre la Guía Pokémon con la especie (y la habilidad, si se sabe). Solo con internet.
export default function GuideLink({ species, ability }) {
  const online = useOnline();
  if (!online || !species) return null;
  const q = new URLSearchParams({ p: species });
  if (ability) q.set('hab', ability);
  return (
    <Link className="guide-link" to={`/guia?${q}`} title="Ver movimientos, habilidades y evoluciones">
      🔎 Consultar info
    </Link>
  );
}
