const express = require('express');
const router = express.Router();
const dbService = require('../services/dbService');

function parseUserNames(raw, count) {
  let list = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed.map(x => String(x).trim()).filter(Boolean);
    } catch {
      list = String(raw).split(',').map(x => x.trim()).filter(Boolean);
    }
  }
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push(list[i] || `Utilisateur ${i + 1}`);
  }
  return result;
}

router.get('/usage', (req, res, next) => {
  try {
    const settings = dbService.getAllSettings();
    const totalPlanGB = parseFloat(settings.totalQuotaGB || 100);
    const dailyQuotaGB = parseFloat(settings.dailyQuotaGB || 3.33);
    const dailyWarningGB = parseFloat(settings.dailyWarningGB || 3.0);
    const userCount = Math.max(1, parseInt(settings.userCount || 3, 10));
    const userNames = parseUserNames(settings.userNames, userCount);

    const history = dbService.getHistory(30);
    const today = history[history.length - 1] || { totalGB: 2.74, user1GB: 1.05, user2GB: 0.98, user3GB: 0.71 };

    // Somme cumulée du mois
    const monthlyUsedGB = +history.reduce((acc, h) => acc + (h.totalGB || 0), 0).toFixed(2);
    const remainingPlanGB = Math.max(0, +(totalPlanGB - monthlyUsedGB).toFixed(2));
    const monthlyPercent = totalPlanGB > 0 ? Math.min(100, Math.round((monthlyUsedGB / totalPlanGB) * 100)) : 0;

    // Données du jour
    const dailyUsedGB = today.totalGB || 0;
    const remainingDailyGB = Math.max(0, +(dailyQuotaGB - dailyUsedGB).toFixed(2));
    const dailyPercent = dailyQuotaGB > 0 ? Math.min(100, Math.round((dailyUsedGB / dailyQuotaGB) * 100)) : 0;

    // Répartition dynamique selon le nombre d'utilisateurs configurés
    const rawShares = [today.user1GB || 0, today.user2GB || 0, today.user3GB || 0];
    const roommates = userNames.map((name, idx) => {
      const usedGB = idx < 3
        ? +(rawShares[idx]).toFixed(2)
        : +(dailyUsedGB / userCount).toFixed(2);
      const sharePercent = dailyUsedGB > 0 ? Math.round((usedGB / dailyUsedGB) * 100) : Math.round(100 / userCount);
      return { name, usedGB, sharePercent };
    });

    // Alertes
    const isOverWarning = dailyUsedGB >= dailyWarningGB;
    const isDailyExceeded = dailyUsedGB >= dailyQuotaGB;
    const isPlanAlmostEmpty = remainingPlanGB <= Math.max(5, totalPlanGB * 0.1);

    res.json({
      totalPlanGB,
      monthlyUsedGB,
      remainingPlanGB,
      monthlyPercent,
      dailyQuotaGB,
      dailyUsedGB,
      remainingDailyGB,
      dailyPercent,
      dailyWarningGB,
      userCount,
      userNames,
      quotaPerUserGB: +(dailyQuotaGB / userCount).toFixed(2),
      roommates,
      alerts: {
        overWarning: isOverWarning,
        dailyExceeded: isDailyExceeded,
        planAlmostEmpty: isPlanAlmostEmpty
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', (req, res, next) => {
  try {
    const limit = parseInt(req.query.days || 30, 10);
    const history = dbService.getHistory(limit);
    res.json(history);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
