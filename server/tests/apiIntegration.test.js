process.env.NODE_ENV = 'test';
process.env.MODE = 'mock';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

// Charger l'application Express
const app = require('../src/server');

describe('API REST Integration Tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      // Écoute sur un port aléatoire pour les tests
      server = app.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  async function fetchJson(endpoint, options = {}) {
    const res = await fetch(`${baseUrl}${endpoint}`, options);
    const data = await res.json();
    return { status: res.status, data };
  }

  test('GET /health - Contrôle de santé Express', async () => {
    const { status, data } = await fetchJson('/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  test('GET /api/status - Métriques générales modem', async () => {
    const { status, data } = await fetchJson('/api/status');
    assert.equal(status, 200);
    assert.ok(data.operator);
    assert.ok(typeof data.signalDbm === 'number');
    assert.ok(typeof data.batteryPercent === 'number');
    assert.equal(data.imei, undefined, 'Pas d\'IMEI exposé');
  });

  test('GET /api/usage - Quotas et forfait 100 Go', async () => {
    const { status, data } = await fetchJson('/api/usage');
    assert.equal(status, 200);
    assert.equal(data.totalPlanGB, 100);
    assert.equal(data.userCount, 3);
    assert.equal(data.dailyQuotaGB, 3.33);
    assert.ok(data.monthlyUsedGB > 0);
    assert.ok(data.roommates.length === 3);
  });

  test('GET /api/history - Historique sur 30 jours', async () => {
    const { status, data } = await fetchJson('/api/history?days=30');
    assert.equal(status, 200);
    assert.ok(Array.isArray(data));
    assert.ok(data.length > 0 && data.length <= 30);
  });

  test('GET /api/devices - Liste des stations et sécurité', async () => {
    const { status, data } = await fetchJson('/api/devices');
    assert.equal(status, 200);
    assert.ok(Array.isArray(data));
    assert.ok(data.length >= 3);
    assert.ok(data[0].mac);
  });

  test('POST /api/devices/:mac/block - Blocage MAC valide et validation regex', async () => {
    // MAC invalide
    const badRes = await fetchJson('/api/devices/invalid-mac/block', { method: 'POST' });
    assert.equal(badRes.status, 400);

    // MAC valide
    const goodRes = await fetchJson('/api/devices/A4:83:E7:22:11:4F/block', { method: 'POST' });
    assert.equal(goodRes.status, 200);
    assert.equal(goodRes.data.success, true);
  });

  test('GET /api/sms & POST /api/sms - Gestion des SMS sécurisée', async () => {
    const { status, data } = await fetchJson('/api/sms');
    assert.equal(status, 200);
    assert.ok(Array.isArray(data.sms));

    const postRes = await fetchJson('/api/sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: '555', message: 'SOLDE' })
    });
    assert.equal(postRes.status, 200);
    assert.equal(postRes.data.success, true);
  });

  test('POST /api/actions/reboot - Doit exiger une confirmation explicite', async () => {
    // Sans confirmation
    const noConfirm = await fetchJson('/api/actions/reboot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmed: false })
    });
    assert.equal(noConfirm.status, 400);

    // Avec confirmation
    const withConfirm = await fetchJson('/api/actions/reboot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmed: true })
    });
    assert.equal(withConfirm.status, 200);
    assert.equal(withConfirm.data.success, true);
  });
});
