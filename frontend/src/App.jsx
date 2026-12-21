import { useEffect, useState } from 'react';
import { warmCache } from './api';
import { Routes, Route } from 'react-router-dom';
import Mostrar from './pages/Mostrar';
import Administrar from './pages/Administrar';
import Bitacoras from './pages/Bitacoras';
import Historial from './pages/Historial';
import Leyendas from './pages/Leyendas';
import Login from './pages/Login';
import { getSession } from './session';
import Series from './pages/Series';
import TablaTipos from './pages/TablaTipos';
import Guia from './pages/Guia';
import Estadisticas from './pages/Estadisticas';
import Perfil from './pages/Perfil';
import Minijuegos from './pages/Minijuegos';
import OfflineBar from './components/OfflineBar';

export default function App() {
  const [session, setSession] = useState(getSession);

  // Guarda en el dispositivo lo necesario para usar la app sin internet
  useEffect(() => {
    if (session?.token) warmCache();
  }, [session?.token]);

  if (!session?.token) return <Login onLogin={setSession} />;

  return (
    <>
      <OfflineBar />
      <Routes>
        <Route path="/" element={<Mostrar />} />
        <Route path="/admin" element={<Administrar />} />
        <Route path="/bitacoras" element={<Bitacoras />} />
        <Route path="/historial" element={<Historial />} />
        <Route path="/leyendas" element={<Leyendas />} />
        <Route path="/series" element={<Series />} />
        <Route path="/tipos" element={<TablaTipos />} />
        <Route path="/guia" element={<Guia />} />
        <Route path="/estadisticas" element={<Estadisticas />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/minijuegos" element={<Minijuegos />} />
      </Routes>
      <footer className="footer">
        © 2026 PokéLocke Tracker — Diseñado para entrenadores de élite.
      </footer>
    </>
  );
}