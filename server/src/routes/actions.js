const express = require('express');
const router = express.Router();
const m23Service = require('../services/m23Service');

router.post('/actions/reboot', async (req, res, next) => {
  const { confirmed } = req.body;
  if (confirmed !== true) {
    return res.status(400).json({
      error: 'ConfirmationRequired',
      message: 'Le redémarrage exige une confirmation explicite { confirmed: true }.'
    });
  }

  try {
    const result = await m23Service.rebootModem(confirmed);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
