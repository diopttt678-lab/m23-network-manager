const express = require('express');
const router = express.Router();
const m23Service = require('../services/m23Service');

router.get('/status', async (req, res, next) => {
  try {
    const status = await m23Service.getStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

router.get('/system', async (req, res, next) => {
  try {
    const sys = await m23Service.getSysInfo();
    res.json(sys);
  } catch (err) {
    next(err);
  }
});

router.get('/wifi', async (req, res, next) => {
  try {
    const wifi = await m23Service.getWifiInfo();
    res.json(wifi);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
