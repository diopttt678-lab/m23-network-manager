const express = require('express');
const router = express.Router();
const dbService = require('../services/dbService');
const m23Service = require('../services/m23Service');

function buildSystemSummary() {
  return {
    mode: m23Service.mode,
    modemBaseUrl: m23Service.baseUrl,
    modemCmdPath: m23Service.cmdPath || '(racine /)',
    rawModemCmdPath: m23Service.cmdPath || '',
    modemUsername: m23Service.username,
    hasModemPassword: Boolean(m23Service.password),
    enableRealReboot: m23Service.enableRealReboot,
    enableRealSms: m23Service.enableRealSms,
    enableRealMacControl: m23Service.enableRealMacControl
  };
}

router.get('/settings', (req, res, next) => {
  try {
    const settings = dbService.getAllSettings();
    res.json({
      settings,
      system: buildSystemSummary()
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

    const numericKeys = ['totalQuotaGB', 'userCount', 'dailyQuotaGB', 'dailyWarningGB'];
    for (const key of numericKeys) {
      if (updates[key] !== undefined) {
        const num = Number(updates[key]);
        if (!Number.isFinite(num) || num <= 0) {
          return res.status(400).json({ error: `Paramètre '${key}' invalide.` });
        }
        dbService.updateSetting(key, num);
      }
    }

    if (updates.userNames !== undefined) {
      let parsedNames = updates.userNames;
      if (typeof parsedNames === 'string') {
        try {
          parsedNames = JSON.parse(parsedNames);
        } catch {
          parsedNames = parsedNames.split(',').map(s => s.trim()).filter(Boolean);
        }
      }
      if (!Array.isArray(parsedNames) || parsedNames.length === 0) {
        return res.status(400).json({ error: 'Liste des utilisateurs invalide.' });
      }
      const cleanNames = parsedNames.slice(0, 10).map(n => String(n).trim()).filter(Boolean);
      dbService.updateSetting('userNames', JSON.stringify(cleanNames));
    }

    for (const key of ['theme', 'maskWanIp']) {
      if (updates[key] !== undefined) {
        dbService.updateSetting(key, updates[key]);
      }
    }

    res.json({
      success: true,
      settings: dbService.getAllSettings(),
      system: buildSystemSummary()
    });
  } catch (err) {
    next(err);
  }
});

router.post('/settings/modem', (req, res) => {
  try {
    const { mode, modemBaseUrl, modemCmdPath, modemUsername, modemPassword } = req.body || {};
    m23Service.updateConnectionConfig({
      mode,
      modemBaseUrl,
      modemCmdPath,
      modemUsername,
      modemPassword
    });

    res.json({
      success: true,
      message: m23Service.mode === 'real'
        ? `Modem configuré sur ${m23Service.baseUrl} (Mode Réel).`
        : 'Basculé en Mode Simulation (Démo).',
      system: buildSystemSummary()
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      error: 'InvalidModemConfig',
      message: err.message
    });
  }
});

router.post('/settings/modem/test', async (req, res) => {
  try {
    const { modemBaseUrl, modemCmdPath, modemUsername, modemPassword } = req.body || {};
    const result = await m23Service.testConnection({
      modemBaseUrl,
      modemCmdPath,
      modemUsername,
      modemPassword
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      success: false,
      reachable: false,
      authenticated: false,
      message: err.message
    });
  }
});

module.exports = router;
