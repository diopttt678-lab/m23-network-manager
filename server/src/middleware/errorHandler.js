/**
 * errorHandler.js
 * Middleware centralisé de gestion des erreurs
 */

function errorHandler(err, req, res, next) {
  // SÉCURITÉ : Ne jamais exposer les stacktraces internes ni les mots de passe
  console.error(`[Error] ${req.method} ${req.originalUrl} - ${err.message}`);

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: err.name || 'InternalServerError',
    message: err.message || 'Une erreur inattendue est survenue.',
    timestamp: new Date().toISOString()
  });
}

module.exports = errorHandler;
