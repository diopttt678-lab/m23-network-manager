/**
 * server.js
 * Point d'entrée principal de l'application M23 Network Manager (Backend Express)
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('node:path');

// Middlewares
const authMiddleware = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

// Routes
const statusRoutes = require('./routes/status');
const devicesRoutes = require('./routes/devices');
const usageRoutes = require('./routes/usage');
const smsRoutes = require('./routes/sms');
const settingsRoutes = require('./routes/settings');
const actionsRoutes = require('./routes/actions');
const m23Service = require('./services/m23Service');

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1'; // SÉCURITÉ : écoute locale stricte par défaut

// Configuration CORS (autorise l'origine Vite locale)
app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Journalisation assainie en mode hors test
if (process.env.NODE_ENV !== 'test') {
  app.use((req, res, next) => {
    const time = new Date().toISOString().substring(11, 19);
    console.log(`[${time}] ${req.method} ${req.path}`);
    next();
  });
}

// Enregistrement des routes de l'API
app.use('/api', authMiddleware);
app.use('/api', statusRoutes);
app.use('/api', devicesRoutes);
app.use('/api', usageRoutes);
app.use('/api', smsRoutes);
app.use('/api', settingsRoutes);
app.use('/api', actionsRoutes);

// Servir le frontend React précompilé en production
const distPath = path.resolve(__dirname, '../../client/dist');
app.use(express.static(distPath));

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    mode: m23Service.mode,
    modemBaseUrl: m23Service.baseUrl,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Fallback SPA pour React Router
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path === '/health') return next();
  const indexHtml = path.join(distPath, 'index.html');
  res.sendFile(indexHtml, (err) => {
    if (err) next();
  });
});

// Middleware d'erreur centralisé
app.use(errorHandler);

if (require.main === module) {
  const server = app.listen(PORT, HOST, () => {
    console.log(`\n=============================================================`);
    console.log(`📡 M23 Network Manager API en cours d'exécution sur http://${HOST}:${PORT}`);
    console.log(`⚙️  Mode actif : ${m23Service.mode.toUpperCase()} (${m23Service.baseUrl})`);
    console.log(`🔒 Liaison réseau : ${HOST} (Sécurité locale)`);
    console.log(`=============================================================\n`);
  });

  // Gestion de l'arrêt propre
  process.on('SIGTERM', () => {
    console.log('Fermeture du serveur...');
    server.close(() => process.exit(0));
  });
}

module.exports = app;
