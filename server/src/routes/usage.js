const express = require('express');
const router = express.Router();
const dbService = require('../services/dbService');

router.get('/usage', (req, res, next) => {
  try {
    const settings = dbService.getAllSettings();
    const totalPlanGB = parseFloat(settings.totalQuotaGB || 100);
    const dailyQuotaGB = parseFloat(settings.dailyQuotaGB || 3.33);
    const dailyWarningGB = parseFloat(settings.dailyWarningGB || 3.0);
    const userCount = parseInt(settings.userCount || 3, 10);

    const history = dbService.getHistory(30);
    const today = history[history.length - 1] || { totalGB: 2.74, user1GB: 1.05, user2GB: 0.98, user3GB: 0.71 };

    // Somme cumulée du mois
    const monthlyUsedGB = +history.reduce((acc, h) => acc + (h.totalGB || 0), 0).toFixed(2);
    const remainingPlanGB = Math.max(0, +(totalPlanGB - monthlyUsedGB).toFixed(2));
    const monthlyPercent = Math.min(100, Math.round((monthlyUsedGB / totalPlanGB) * 100));

    // Données du jour
    const dailyUsedGB = today.totalGB;
    const remainingDailyGB = Math.max(0, +(dailyQuotaGB - dailyUsedGB).toFixed(2));
    const dailyPercent = Math.min(100, Math.round((dailyUsedGB / dailyQuotaGB) * 100));

    // Alertes
    const isOverWarning = dailyUsedGB >= dailyWarningGB;
    const isDailyExceeded = dailyUsedGB >= dailyQuotaGB;
    const isPlanAlmostEmpty = remainingPlanGB <= 10;

    res.json({
      totalPlanGB,
      monthlyUsedGB,
      remainingPlanGB,
      monthlyPercent,
      dailyQuotaGB,
      dailyUsedGB,
      remainingDailyGB,
      dailyPercent,
      userCount,
      quotaPerUserGB: +(dailyQuotaGB / userCount).toFixed(2),
      roommates: [
        { name: 'Alex', usedGB: today.user1GB, sharePercent: Math.round((today.user1GB / dailyUsedGB) * 100) },
        { name: 'Mehdi', usedGB: today.user2GB, sharePercent: Math.round((today.user2GB / dailyUsedGB) * 100) },
        { name: 'Maxime', usedGB: today.user3GB, sharePercent: Math.round((today.user3GB / dailyUsedGB) * 100) }
      ],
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
