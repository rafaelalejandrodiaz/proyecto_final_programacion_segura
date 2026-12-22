'use strict';
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config/env');
const { middlewareSesion } = require('./config/sesion');
const { prepararCsrf, verificarCsrf } = require('./middleware/csrf');
const { noEncontrado, manejadorErrores } = require('./middleware/errores');
const { rutaInicio } = require('./controllers/authController');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
if (config.trustProxy) app.set('trust proxy', 1);

// Ayudas para las vistas (solo formato; todo se imprime escapado con <%= %>)
const formatoFecha = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Mexico_City',
});
app.locals.fecha = (valor) => (valor ? formatoFecha.format(new Date(valor)) : '—');
app.locals.nombreStride = {
  S: 'Suplantación (Spoofing)',
  T: 'Manipulación (Tampering)',
  R: 'Repudio (Repudiation)',
  I: 'Fuga de información (Information disclosure)',
  D: 'Denegación de servicio (DoS)',
  E: 'Elevación de privilegios (Elevation)',
};

// Cabeceras de seguridad: CSP solo permite recursos del propio sitio (sin CDNs ni scripts en línea)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: config.https ? [] : null,
    },
  },
  strictTransportSecurity: config.https,
}));

// Archivos estáticos: Bootstrap desde node_modules (sin CDN) y estilos propios
app.use('/vendor/bootstrap', express.static(
  path.join(__dirname, '..', 'node_modules', 'bootstrap', 'dist'),
  { index: false },
));
app.use('/static', express.static(path.join(__dirname, 'public'), { index: false }));

// Verificación de vida para Docker: no consulta ni expone nada
app.get('/salud', (req, res) => res.type('text').send('ok'));

app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(middlewareSesion);
app.use(prepararCsrf);
app.use((req, res, next) => {
  res.locals.usuario = req.session.usuario || null;
  next();
});

// Rutas con subida de archivos: van ANTES de verificarCsrf global y lo llaman después de multer
app.use(require('./routes/subidasRoutes'));

app.use(verificarCsrf);

app.get('/', (req, res) => res.redirect(req.session.usuario ? rutaInicio(req.session.usuario.rol) : '/login'));
app.use(require('./routes/authRoutes'));
app.use('/analista', require('./routes/analistaRoutes'));
app.use('/auditor', require('./routes/auditorRoutes'));

app.use(noEncontrado);
app.use(manejadorErrores);

module.exports = app;
