const express = require('express');
const router = express.Router();
const m23Service = require('../services/m23Service');
const dbService = require('../services/dbService');

const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;

router.get('/devices', async (req, res, next) => {
  try {
    const devices = await m23Service.getConnectedDevices();
    res.json(devices);
  } catch (err) {
    next(err);
  }
});

router.post('/devices/:mac/block', async (req, res, next) => {
  const { mac } = req.params;
  if (!mac || !MAC_REGEX.test(mac)) {
    return res.status(400).json({ error: 'Format d\'adresse MAC invalide.' });
  }

  try {
    // Si la commande modem réelle n'a pas été confirmée et activée
    if (m23Service.mode === 'mock' || !m23Service.enableRealMacControl) {
      dbService.setDeviceBlocked(mac, true);
      return res.json({
        success: true,
        mode: m23Service.mode === 'mock' ? 'mock' : 'simulated_guard',
        message: `Appareil ${mac} bloqué en base locale (ENABLE_REAL_MAC_CONTROL désactivé).`
      });
    }

    // Dans le futur, lorsque la commande JSON exacte de blocage aura été capturée
    return res.status(501).json({
      error: 'NotImplemented',
      message: 'Commande réelle de blocage MAC en attente de validation du protocole M23.'
    });
  } catch (err) {
    next(err);
  }
});

router.post('/devices/:mac/unblock', async (req, res, next) => {
  const { mac } = req.params;
  if (!mac || !MAC_REGEX.test(mac)) {
    return res.status(400).json({ error: 'Format d\'adresse MAC invalide.' });
  }

  try {
    if (m23Service.mode === 'mock' || !m23Service.enableRealMacControl) {
      dbService.setDeviceBlocked(mac, false);
      return res.json({
        success: true,
        mode: m23Service.mode === 'mock' ? 'mock' : 'simulated_guard',
        message: `Appareil ${mac} débloqué.`
      });
    }

    return res.status(501).json({
      error: 'NotImplemented',
      message: 'Commande réelle de déblocage MAC en attente de validation du protocole M23.'
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/devices/:mac', async (req, res, next) => {
  const { mac } = req.params;
  const { userAssigned } = req.body;
  if (!mac || !MAC_REGEX.test(mac)) {
    return res.status(400).json({ error: 'Format d\'adresse MAC invalide.' });
  }

  try {
    dbService.updateDeviceUser(mac, userAssigned || 'Non assigné');
    res.json({ success: true, mac, userAssigned });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
