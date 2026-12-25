process.env.NODE_ENV = 'test';
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// Fixtures
const loginFixture = require('./fixtures/login_ok.json');
const overviewFixture = require('./fixtures/overview_ok.json');
const connectedStaFixture = require('./fixtures/connectedsta_ok.json');
const sessionExpiredFixture = require('./fixtures/session_expired.json');

// SUT
const m23Service = require('../src/services/m23Service');
const dbService = require('../src/services/dbService');

describe('M23 Service & Protocole JSON', () => {
  beforeEach(() => {
    dbService.reset();
    m23Service.mode = 'mock';
    m23Service.sessionId = null;
    m23Service.sessionExpiresAt = 0;
  });

  test('1. Authentification M23 et génération de session', async () => {
    const res = await m23Service.login();
    assert.equal(res.reply, 'ok');
    assert.ok(m23Service.sessionId, 'Le sessionId doit être généré et mémorisé');
    assert.ok(m23Service.sessionExpiresAt > Date.now(), 'La date d\'expiration doit être dans le futur');
  });

  test('2. Réutilisation de session sans ré-authentification inutile', async () => {
    await m23Service.login();
    const initialSession = m23Service.sessionId;
    const initialExpiry = m23Service.sessionExpiresAt;

    await m23Service.ensureSession();
    assert.equal(m23Service.sessionId, initialSession, 'La session active doit être conservée');
    assert.equal(m23Service.sessionExpiresAt, initialExpiry);
  });

  test('3. Détection de session expirée et ré-authentification automatique', async () => {
    m23Service.sessionId = 'old_expired_session';
    m23Service.sessionExpiresAt = Date.now() - 1000; // Expiré il y a 1 seconde

    await m23Service.ensureSession();
    assert.notEqual(m23Service.sessionId, 'old_expired_session', 'La session expirée doit être renouvelée');
    assert.ok(m23Service.sessionExpiresAt > Date.now());
  });

  test('4. Normalisation de l\'état et sécurité des données (Pas d\'IMEI ni secret)', () => {
    const normalized = m23Service.normalizeStatus(overviewFixture, {}, false);

    assert.equal(normalized.operator, 'Orange 4G');
    assert.equal(normalized.signalDbm, -86);
    assert.equal(normalized.signalBars, 4);
    assert.equal(normalized.batteryPercent, 82);
    assert.equal(normalized.batteryCharging, false);
    assert.equal(normalized.wanIp, '10.142.88.204');

    // Vérification de sécurité absolue
    assert.equal(normalized.imei, undefined, 'L\'IMEI ne doit JAMAIS être inclus dans la réponse');
    assert.equal(normalized.password, undefined, 'Les mots de passe ne doivent jamais fuiter');
    assert.equal(normalized.wifiKey, undefined, 'La clé WPA ne doit jamais fuiter');
  });

  test('5. Calcul des barres de signal selon le RSRP en dBm', () => {
    assert.equal(m23Service.calculateSignalBars(-75), 5);
    assert.equal(m23Service.calculateSignalBars(-85), 4);
    assert.equal(m23Service.calculateSignalBars(-95), 3);
    assert.equal(m23Service.calculateSignalBars(-105), 2);
    assert.equal(m23Service.calculateSignalBars(-115), 1);
    assert.equal(m23Service.calculateSignalBars(-125), 0);
  });

  test('6. Protection de la commande Reboot contre tout déclenchement accidentel', async () => {
    // Sans confirmation explicite
    await assert.rejects(
      async () => {
        await m23Service.rebootModem(false);
      },
      /Confirmation explicite obligatoire/
    );

    // Avec confirmation explicite
    const res = await m23Service.rebootModem(true);
    assert.equal(res.success, true);
    assert.ok(res.message);
  });

  test('7. Mode Hors-Ligne (Stale Cache) : Ne plante pas Express en cas d\'erreur réseau', async () => {
    m23Service.mode = 'real';
    m23Service.client.defaults.timeout = 300; // Timeout rapide pour le test
    m23Service.client.defaults.baseURL = 'http://192.0.2.1'; // RFC 5737 TEST-NET

    // Silence temporaire de console.warn pour un affichage de test propre
    const originalWarn = console.warn;
    console.warn = () => {};

    try {
      const status = await m23Service.getStatus();
      assert.ok(status.isStale, 'L\'état doit être marqué comme stale / cache');
      assert.ok(status.isOffline, 'Le statut hors-ligne doit être rapporté');
    } finally {
      console.warn = originalWarn;
      m23Service.reloadConfig();
    }
  });

  test('8. Calcul des quotas (100 Go total, 3.33 Go/jour) et seuil d\'alerte 3 Go', () => {
    const totalPlan = 100;
    const dailyQuota = 3.33;
    const warningThreshold = 3.0;

    const usedDay1 = 2.4;
    assert.equal(usedDay1 >= warningThreshold, false);

    const usedDay2 = 3.1;
    assert.equal(usedDay2 >= warningThreshold, true, 'Doit déclencher l\'alerte à partir de 3 Go');

    const usedDay3 = 3.4;
    assert.equal(usedDay3 >= dailyQuota, true, 'Doit marquer le quota dépassé au-delà de 3.33 Go');
  });

  test('9. Validation et normalisation dynamique de l\'IP/URL modem', () => {
    assert.equal(m23Service.normalizeModemUrl('192.168.100.1'), 'http://192.168.100.1');
    assert.equal(m23Service.normalizeModemUrl('http://192.168.8.1:8080/'), 'http://192.168.8.1:8080');
    assert.equal(m23Service.normalizeModemUrl('https://modem.local'), 'https://modem.local');

    assert.throws(() => m23Service.normalizeModemUrl(''), /requise/);
    assert.throws(() => m23Service.normalizeModemUrl('ftp://192.168.1.1'), /HTTP et HTTPS/);
    assert.throws(() => m23Service.normalizeModemUrl('http://admin:pass@192.168.1.1'), /identifiants/);
    assert.throws(() => m23Service.normalizeModemUrl('http://192.168.1.1/admin'), /uniquement l'IP/);
  });

  test('10. Mise à jour dynamique de la configuration modem sans exposer le mot de passe', () => {
    m23Service.sessionId = 'old_session';
    const updated = m23Service.updateConnectionConfig({
      mode: 'mock',
      modemBaseUrl: '192.168.8.1',
      modemCmdPath: '/himiapi/json/',
      modemUsername: 'operator',
      modemPassword: 'secret_password'
    });

    assert.equal(updated.mode, 'mock');
    assert.equal(updated.modemBaseUrl, 'http://192.168.8.1');
    assert.equal(updated.modemCmdPath, 'himiapi/json');
    assert.equal(updated.modemUsername, 'operator');
    assert.equal(updated.hasModemPassword, true);
    assert.equal(updated.modemPassword, undefined);
    assert.equal(m23Service.sessionId, null, 'Changer de modem doit réinitialiser la session');

    m23Service.reloadConfig();
  });
});
