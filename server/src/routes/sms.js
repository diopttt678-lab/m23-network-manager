const express = require('express');
const router = express.Router();
const m23Service = require('../services/m23Service');
const dbService = require('../services/dbService');

router.get('/sms', (req, res, next) => {
  try {
    const list = dbService.getAllSms();
    res.json({
      sms: list,
      realSmsEnabled: m23Service.enableRealSms
    });
  } catch (err) {
    next(err);
  }
});

router.post('/sms', async (req, res, next) => {
  const { recipient, message } = req.body;
  if (!recipient || !message || message.trim() === '') {
    return res.status(400).json({ error: 'Destinataire et contenu requis.' });
  }

  try {
    // Si l'envoi réel est désactivé (garde-fou obligatoire)
    if (m23Service.mode === 'mock' || !m23Service.enableRealSms) {
      const newSms = {
        id: 'local_' + Date.now(),
        sender: `Moi -> ${recipient}`,
        date: new Date().toISOString().replace('T', ' ').substring(0, 19),
        content: message,
        isRead: 1
      };
      dbService.addSms(newSms);

      // Simulation de réponse de solde opérateur si demandé
      if (message.toUpperCase().includes('SOLDE')) {
        setTimeout(() => {
          dbService.addSms({
            id: 'sim_reply_' + Date.now(),
            sender: recipient,
            date: new Date().toISOString().replace('T', ' ').substring(0, 19),
            content: `Info Conso : Votre volume restant est estimé à 58.2 Go sur votre forfait de 100 Go.`,
            isRead: 0
          });
        }, 1500);
      }

      return res.json({
        success: true,
        mode: m23Service.mode === 'mock' ? 'mock' : 'simulated_guard',
        message: 'Message enregistré localement (ENABLE_REAL_SMS est désactivé pour la sécurité).'
      });
    }

    // Dans le futur, lorsque la commande JSON exacte aura été validée
    return res.status(501).json({
      error: 'NotImplemented',
      message: 'Commande réelle d\'envoi SMS en attente de vérification matérielle.'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
