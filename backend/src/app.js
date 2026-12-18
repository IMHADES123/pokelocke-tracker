require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || true }));
app.use(express.json({ limit: '3mb' })); // 3 MB: imágenes subidas de leyendas y fotos de perfil

// Perfiles: /api/auth es público (entrar); todo lo demás exige sesión
const { requireUser } = require('./middleware/auth');
app.use('/api/auth', require('./routes/auth'));
// Imágenes subidas de leyendas: públicas porque las <img> no mandan el token
const { getLegendImage } = require('./controllers/legendsController');
app.get('/api/legend-images/:id', getLegendImage);
// Fotos de perfil: también públicas
app.get('/api/trainer-photos/:id', require('./controllers/authController').getPhoto);
app.get('/api/trainer-sprites/:id', require('./controllers/authController').getCustomSprite);
app.use('/api', requireUser);

app.use('/api/catalogs', require('./routes/catalogs'));
app.use('/api/lockes', require('./routes/lockes'));
app.use('/api/scores', require('./routes/scores'));
app.use('/api/legends', require('./routes/legends'));
app.use('/api/series', require('./routes/series'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/minigames', require('./routes/minigames'));

app.get('/', (req, res) => res.json({ ok: true, message: 'PokéLocke API' }));

const { notFound, errorHandler } = require('./middleware/errors');
app.use('/api', notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`API en http://localhost:${PORT}`));