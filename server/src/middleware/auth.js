/**
 * auth.js
 * Middleware de sécurité et d'authentification pour l'API locale
 */

function authMiddleware(req, res, next) {
  const appPassword = process.env.APP_PASSWORD;

  // Si aucun mot de passe applicatif n'est configuré, accès direct autorisé en localhost
  if (!appPassword || appPassword.trim() === '') {
    return next();
  }

  // Vérification de l'en-tête Authorization ou cookie session
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    if (token === appPassword) {
      return next();
    }
  }

  // Vérification via paramètre ou session
  const customHeader = req.headers['x-app-password'];
  if (customHeader && customHeader === appPassword) {
    return next();
  }

  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Authentification requise pour accéder aux fonctions du manager local.'
  });
}

module.exports = authMiddleware;
