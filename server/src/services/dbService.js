/**
 * dbService.js
 * Gestion de la persistance SQLite locale via le module natif node:sqlite (Node.js 22+)
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

class DbService {
  constructor(dbPath) {
    const dataDir = path.dirname(dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.initSchema();
    this.seedDefaultData();
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE IF NOT EXISTS history (
        date TEXT PRIMARY KEY,
        totalBytes INTEGER,
        totalGB REAL,
        user1GB REAL,
        user2GB REAL,
        user3GB REAL,
        note TEXT
      );

      CREATE TABLE IF NOT EXISTS devices (
        mac TEXT PRIMARY KEY,
        hostname TEXT,
        ip TEXT,
        userAssigned TEXT,
        isBlocked INTEGER DEFAULT 0,
        source TEXT DEFAULT 'mock',
        isOnline INTEGER DEFAULT 1,
        firstSeen TEXT,
        lastSeen TEXT
      );

      CREATE TABLE IF NOT EXISTS alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT,
        message TEXT,
        timestamp TEXT,
        isRead INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS modem_cache (
        key TEXT PRIMARY KEY,
        data TEXT,
        updatedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS sms (
        id TEXT PRIMARY KEY,
        sender TEXT,
        date TEXT,
        content TEXT,
        isRead INTEGER DEFAULT 0
      );
    `);

    // Migration douce pour bases SQLite existantes
    const deviceCols = this.db.prepare('PRAGMA table_info(devices)').all().map(c => c.name);
    if (!deviceCols.includes('source')) {
      this.db.exec("ALTER TABLE devices ADD COLUMN source TEXT DEFAULT 'mock'");
    }
    if (!deviceCols.includes('isOnline')) {
      this.db.exec('ALTER TABLE devices ADD COLUMN isOnline INTEGER DEFAULT 1');
    }
  }

  seedDefaultData() {
    // 1. Paramètres par défaut
    const defaultSettings = [
      ['totalQuotaGB', process.env.TOTAL_QUOTA_GB || '100'],
      ['userCount', process.env.USER_COUNT || '3'],
      ['dailyQuotaGB', process.env.DAILY_QUOTA_GB || '3.33'],
      ['dailyWarningGB', process.env.DAILY_WARNING_GB || '3.0'],
      ['userNames', JSON.stringify(['Utilisateur 1', 'Utilisateur 2', 'Utilisateur 3'])],
      ['theme', 'dark'],
      ['maskWanIp', 'true']
    ];

    const insertSetting = this.db.prepare(`
      INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
    `);

    for (const [k, v] of defaultSettings) {
      insertSetting.run(k, v);
    }

    // 2. Historique 30 jours si vide
    const countHistory = this.db.prepare('SELECT COUNT(*) as c FROM history').all()[0].c;
    if (countHistory === 0) {
      const insertHist = this.db.prepare(`
        INSERT INTO history (date, totalBytes, totalGB, user1GB, user2GB, user3GB, note)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const now = new Date();
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];

        // Variation réaliste autour de 2.2 Go à 4.1 Go
        const totalGB = +(2.1 + (i % 7 === 0 ? 1.8 : Math.random() * 1.4)).toFixed(2);
        const bytes = Math.round(totalGB * 1024 * 1024 * 1024);
        const u1 = +(totalGB * 0.38).toFixed(2);
        const u2 = +(totalGB * 0.35).toFixed(2);
        const u3 = +(totalGB - u1 - u2).toFixed(2);

        insertHist.run(dateStr, bytes, totalGB, u1, u2, u3, i === 0 ? "Aujourd'hui" : null);
      }
    }

    // 3. Appareils par défaut (mode simulation)
    const countDevices = this.db.prepare('SELECT COUNT(*) as c FROM devices').all()[0].c;
    if (countDevices === 0) {
      const insertDev = this.db.prepare(`
        INSERT INTO devices (mac, hostname, ip, userAssigned, isBlocked, source, isOnline, firstSeen, lastSeen)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const nowStr = new Date().toISOString();
      insertDev.run('A4:83:E7:22:11:4F', 'MacBook Pro (Démo)', '192.168.100.101', 'Utilisateur 1', 0, 'mock', 1, nowStr, nowStr);
      insertDev.run('7C:2A:DB:91:33:AA', 'Smartphone (Démo)', '192.168.100.102', 'Utilisateur 2', 0, 'mock', 1, nowStr, nowStr);
      insertDev.run('E0:2B:96:44:81:7C', 'PC Portable (Démo)', '192.168.100.103', 'Utilisateur 3', 0, 'mock', 1, nowStr, nowStr);
      insertDev.run('68:3E:34:CC:89:12', 'Appareil Inconnu (Démo)', '192.168.100.109', 'Inconnu', 1, 'mock', 0, nowStr, nowStr);
    }

    // 4. SMS initiaux
    const countSms = this.db.prepare('SELECT COUNT(*) as c FROM sms').all()[0].c;
    if (countSms === 0) {
      const insertSms = this.db.prepare(`
        INSERT INTO sms (id, sender, date, content, isRead)
        VALUES (?, ?, ?, ?, ?)
      `);
      insertSms.run('1', 'Orange Info', '2026-11-16 14:20:00', 'Info Conso : Votre Pass 100Go a été activé le 01 du mois. Bon surf !', 1);
      insertSms.run('2', 'Orange Info', '2026-11-14 09:12:00', 'Alerte Quota : Vous avez utilisé 40% de votre volume internet mensuel.', 1);
      insertSms.run('3', '555', '2026-11-10 18:00:00', 'Votre solde de données restant est de 58.2 Go.', 1);
    }
  }

  // --- Helpers Paramètres ---
  getAllSettings() {
    const rows = this.db.prepare('SELECT key, value FROM settings').all();
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    return map;
  }

  updateSetting(key, value) {
    this.db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, String(value));
  }

  // --- Helpers Historique & Usage ---
  getHistory(limit = 30) {
    return this.db.prepare(`
      SELECT date, totalBytes, totalGB, user1GB, user2GB, user3GB, note
      FROM history
      ORDER BY date ASC
      LIMIT ?
    `).all(limit);
  }

  recordDailyUsage(dateStr, totalGB, u1, u2, u3) {
    const bytes = Math.round(totalGB * 1024 * 1024 * 1024);
    this.db.prepare(`
      INSERT INTO history (date, totalBytes, totalGB, user1GB, user2GB, user3GB)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET
        totalBytes = excluded.totalBytes,
        totalGB = excluded.totalGB,
        user1GB = excluded.user1GB,
        user2GB = excluded.user2GB,
        user3GB = excluded.user3GB
    `).run(dateStr, bytes, totalGB, u1, u2, u3);
  }

  // --- Helpers Appareils ---
  getAllDevices(source = null) {
    if (source) {
      return this.db.prepare('SELECT * FROM devices WHERE source = ? ORDER BY isOnline DESC, lastSeen DESC').all(source);
    }
    return this.db.prepare('SELECT * FROM devices ORDER BY isOnline DESC, lastSeen DESC').all();
  }

  markDevicesOffline(source = 'real') {
    this.db.prepare('UPDATE devices SET isOnline = 0 WHERE source = ?').run(source);
  }

  upsertDevice(device) {
    const source = device.source || 'mock';
    const isOnline = device.isOnline !== undefined ? (device.isOnline ? 1 : 0) : 1;
    this.db.prepare(`
      INSERT INTO devices (mac, hostname, ip, userAssigned, isBlocked, source, isOnline, firstSeen, lastSeen)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(mac) DO UPDATE SET
        hostname = COALESCE(excluded.hostname, devices.hostname),
        ip = excluded.ip,
        source = excluded.source,
        isOnline = excluded.isOnline,
        lastSeen = excluded.lastSeen
    `).run(
      device.mac,
      device.hostname || 'Appareil inconnu',
      device.ip,
      device.userAssigned || 'Non assigné',
      device.isBlocked || 0,
      source,
      isOnline,
      device.firstSeen || new Date().toISOString(),
      new Date().toISOString()
    );
  }

  setDeviceBlocked(mac, isBlocked) {
    this.db.prepare('UPDATE devices SET isBlocked = ? WHERE mac = ?').run(isBlocked ? 1 : 0, mac);
  }

  updateDeviceUser(mac, userAssigned) {
    this.db.prepare('UPDATE devices SET userAssigned = ? WHERE mac = ?').run(userAssigned, mac);
  }

  // --- Helpers Cache Modem ---
  getCache(key) {
    const row = this.db.prepare('SELECT data, updatedAt FROM modem_cache WHERE key = ?').all(key)[0];
    if (!row) return null;
    return { data: JSON.parse(row.data), updatedAt: row.updatedAt };
  }

  setCache(key, data) {
    this.db.prepare(`
      INSERT INTO modem_cache (key, data, updatedAt) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET data = excluded.data, updatedAt = excluded.updatedAt
    `).run(key, JSON.stringify(data), new Date().toISOString());
  }

  deleteCache(key) {
    this.db.prepare('DELETE FROM modem_cache WHERE key = ?').run(key);
  }

  // --- Reset pour les tests (isolation SQLite) ---
  reset() {
    this.db.exec(`
      DELETE FROM settings;
      DELETE FROM history;
      DELETE FROM devices;
      DELETE FROM alerts;
      DELETE FROM modem_cache;
      DELETE FROM sms;
    `);
    this.seedDefaultData();
  }

  // --- Helpers Alertes ---
  getAlerts(limit = 20) {
    return this.db.prepare('SELECT * FROM alerts ORDER BY timestamp DESC LIMIT ?').all(limit);
  }

  addAlert(type, message) {
    this.db.prepare(`
      INSERT INTO alerts (type, message, timestamp, isRead)
      VALUES (?, ?, ?, 0)
    `).run(type, message, new Date().toISOString());
  }

  // --- Helpers SMS ---
  getAllSms() {
    return this.db.prepare('SELECT * FROM sms ORDER BY date DESC').all();
  }

  addSms(sms) {
    this.db.prepare(`
      INSERT OR IGNORE INTO sms (id, sender, date, content, isRead)
      VALUES (?, ?, ?, ?, ?)
    `).run(sms.id, sms.sender, sms.date, sms.content, sms.isRead || 0);
  }
}

// Use an isolated database for tests and an overrideable path for deployments.
// This prevents separate Node test workers from opening and writing the
// application database concurrently.
const dbFilePath = process.env.NODE_ENV === 'test'
  ? ':memory:'
  : (process.env.DB_PATH || path.join(__dirname, '..', '..', 'm23_data.db'));
module.exports = new DbService(dbFilePath);
