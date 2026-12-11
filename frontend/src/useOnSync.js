import { useEffect, useRef } from 'react';
import { SYNCED } from './offline';

// Ejecuta fn cada vez que se suben cambios hechos sin conexión (para recargar la página)
export default function useOnSync(fn) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const handler = () => ref.current();
    window.addEventListener(SYNCED, handler);
    return () => window.removeEventListener(SYNCED, handler);
  }, []);
}
