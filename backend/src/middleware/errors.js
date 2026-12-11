// Respuestas de error en JSON y en español para todo /api.
// Express 5 manda aquí los errores de los controladores async (promesas rechazadas).

const PG_ERRORS = {
  '23505': [409, 'Ese registro ya existe'],
  '23503': [400, 'Hace referencia a algo que no existe (revisa tipo, naturaleza, serie o locke)'],
  '23502': [400, 'Falta un dato obligatorio'],
  '23514': [400, 'Algún valor no es válido'],
  '22P02': [400, 'Algún dato tiene un formato inválido (por ejemplo, un id que no es número)'],
  '22001': [400, 'Algún texto es demasiado largo'],
  '22003': [400, 'Algún número está fuera de rango'],
  '42P01': [500, 'Falta una tabla en la base de datos: corre los SQL pendientes de database/'],
};

function notFound(req, res) {
  res.status(404).json({ error: 'Ruta no encontrada' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed')
    return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' });

  const known = PG_ERRORS[err.code];
  if (known) return res.status(known[0]).json({ error: known[1] });

  console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(err.status || 500).json({ error: 'Error del servidor. Intenta de nuevo.' });
}

module.exports = { notFound, errorHandler };
