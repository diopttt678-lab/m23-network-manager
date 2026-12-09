const express = require('express');
const router = express.Router();
const dbService = require('../services/dbService');
const m23Service = require('../services/m23Service');

router.get('/settings', (req, res, next) => {
  try {
    const settings = dbService.getAllSettings();
    res.json({
      settings,
      system: {
        mode: m23Service.mode,
        modemBaseUrl: m23Service.baseUrl,
        modemCmdPath: m23Service.cmdPath || '(racine /)',
        enableRealReboot: m23Service.enableRealReboot,
        enableRealSms: m23Service.enableRealSms,
        enableRealMacControl: m23Service.enableRealMacControl
      }
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/settings', (req, res, next) => {
  try {
    const updates = req.body;
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Données de configuration invalides.' });
    }

    const allowedKeys = ['totalQuotaGB', 'userCount', 'dailyQuotaGB', 'dailyWarningGB', 'theme', 'maskWanIp'];
    for (const key of Object.keys(updates)) {
      if (allowedKeys.includes(key)) {
        dbService.updateSetting(key, updates[key]);
      }
    }

    res.json({
      success: true,
      settings: dbService.getAllSettings()
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
