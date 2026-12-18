// Secciones del menú.
// main: pestaña visible en PC · mobile: botón de la barra de abajo en celular · el resto va en "Más"
export const SECTIONS = [
  { path: '/', label: 'Hall de la Fama', short: 'Hall', icon: 'trophy', main: true, mobile: true },
  { path: '/bitacoras', label: 'Bitácoras de puntuación', short: 'Bitácoras', icon: 'book', main: true, mobile: true },
  { path: '/leyendas', label: 'Leyendas', short: 'Leyendas', icon: 'star', main: true, mobile: true },
  { path: '/estadisticas', label: 'Estadísticas', short: 'Estadísticas', icon: 'chart', main: true },
  { path: '/guia', label: 'Guía Pokémon', short: 'Guía', icon: 'search', main: true, mobile: true, online: true }, // solo con internet
  { path: '/minijuegos', label: 'Minijuegos', short: 'Juegos', icon: 'game', main: true },
  { path: '/admin', label: 'Administrar', short: 'Administrar', icon: 'settings' },
  { path: '/historial', label: 'Historial de bitácoras', short: 'Historial', icon: 'clock' },
  { path: '/series', label: 'Series de vidas', short: 'Series', icon: 'heart' },
  { path: '/tipos', label: 'Tabla de tipos', short: 'Tipos', icon: 'grid' },
  { path: '/perfil', label: 'Mi perfil', short: 'Perfil', icon: 'user' },
];
