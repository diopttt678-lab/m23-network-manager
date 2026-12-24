/**
 * m23Service.js
 * Service d'intégration et adaptateur de protocole pour le modem 4G LTE M23
 * Protocole : JSON-RPC via { cmdid, ... } sur HTTP local
 */

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const axios = require('axios');
const dbService = require('./dbService');

class M23Service {
  constructor() {
    this.sessionId = null;
    this.sessionExpiresAt = 0;
    this.isReauthenticating = false;

    // Client HTTP dédié au modem
    this.client = axios.create({
      baseURL: 'http://192.168.100.1',
      timeout: 4000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) M23-Network-Manager',
        'Accept': 'application/json, text/plain, */*'
      }
    });

    this.reloadConfig();
  }

  /**
   * Valide et normalise l'IP / URL du modem (ex: "192.168.100.1" -> "http://192.168.100.1")
   */
  normalizeModemUrl(input) {
    if (!input || typeof input !== 'string') {
      throw new Error('Adresse IP ou URL du modem requise.');
    }
    const trimmed = input.trim().replace(/\/+$/, '');
    if (!trimmed) {
      throw new Error('Adresse IP ou URL du modem requise.');
    }

    const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `http://${trimmed}`;
    let parsed;
    try {
      parsed = new URL(withScheme);
    } catch {
      throw new Error('Format d\'adresse IP ou URL invalide.');
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('Ne pas inclure d\'identifiants directement dans l\'URL du modem.');
    }
    if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) {
      throw new Error('Entrez uniquement l\'IP ou l\'origine du modem (ex: 192.168.100.1).');
    }
    if (!parsed.hostname || !/^[a-zA-Z0-9.-]+$/.test(parsed.hostname)) {
      throw new Error('Nom d\'hôte ou adresse IP du modem invalide.');
    }

    return parsed.origin;
  }

  /**
   * Recharge la configuration depuis l'environnement et les préférences SQLite persistées
   */
  reloadConfig() {
    const dbSettings = process.env.NODE_ENV !== 'test' ? dbService.getAllSettings() : {};

    this.mode = (dbSettings.mode || process.env.MODE || 'mock').toLowerCase();
    const rawUrl = dbSettings.modemBaseUrl || process.env.MODEM_BASE_URL || 'http://192.168.100.1';
    try {
      this.baseUrl = this.normalizeModemUrl(rawUrl);
    } catch {
      this.baseUrl = 'http://192.168.100.1';
    }
    this.cmdPath = dbSettings.modemCmdPath !== undefined
      ? dbSettings.modemCmdPath
      : (process.env.MODEM_CMD_PATH !== undefined ? process.env.MODEM_CMD_PATH : 'himiapi/json');
    this.username = dbSettings.modemUsername || process.env.MODEM_USERNAME || 'admin';
    this.password = process.env.MODEM_PASSWORD || 'admin';

    this.enableRealReboot = process.env.ENABLE_REAL_REBOOT === 'true';
    this.enableRealSms = process.env.ENABLE_REAL_SMS === 'true';
    this.enableRealMacControl = process.env.ENABLE_REAL_MAC_CONTROL === 'true';

    if (this.client) {
      this.client.defaults.baseURL = this.baseUrl;
    }
  }

  /**
   * Met à jour dynamiquement l'adresse IP, le mode et les identifiants du modem
   */
  updateConnectionConfig({ mode, modemBaseUrl, modemCmdPath, modemUsername, modemPassword } = {}) {
    const prevBaseUrl = this.baseUrl;
    const prevMode = this.mode;

    if (mode !== undefined) {
      const normalizedMode = String(mode).toLowerCase();
      if (!['mock', 'real'].includes(normalizedMode)) {
        throw new Error('Mode invalide (valeurs autorisées : mock ou real).');
      }
      this.mode = normalizedMode;
    }

    if (modemBaseUrl !== undefined) {
      this.baseUrl = this.normalizeModemUrl(modemBaseUrl);
    }

    if (modemCmdPath !== undefined) {
      const cleanedPath = String(modemCmdPath).trim().replace(/^\/+/, '').replace(/\/+$/, '');
      if (cleanedPath.includes('://') || cleanedPath.includes('..')) {
        throw new Error('Chemin API du modem invalide.');
      }
      this.cmdPath = cleanedPath;
    }

    if (modemUsername !== undefined && String(modemUsername).trim() !== '') {
      this.username = String(modemUsername).trim();
    }

    if (modemPassword !== undefined && String(modemPassword) !== '') {
      this.password = String(modemPassword);
    }

    if (this.client) {
      this.client.defaults.baseURL = this.baseUrl;
    }

    // Réinitialise la session et le cache si la cible change
    this.sessionId = null;
    this.sessionExpiresAt = 0;
    if (prevBaseUrl !== this.baseUrl || prevMode !== this.mode) {
      dbService.deleteCache('last_status');
    }

    if (process.env.NODE_ENV !== 'test') {
      dbService.updateSetting('mode', this.mode);
      dbService.updateSetting('modemBaseUrl', this.baseUrl);
      dbService.updateSetting('modemCmdPath', this.cmdPath);
      dbService.updateSetting('modemUsername', this.username);
    }

    return {
      mode: this.mode,
      modemBaseUrl: this.baseUrl,
      modemCmdPath: this.cmdPath || '(racine /)',
      modemUsername: this.username,
      hasModemPassword: Boolean(this.password)
    };
  }

  /**
   * Teste la connexion à une IP/URL de modem sans écraser la configuration active
   */
  async testConnection({ modemBaseUrl, modemCmdPath, modemUsername, modemPassword } = {}) {
    const targetBaseUrl = this.normalizeModemUrl(modemBaseUrl || this.baseUrl);
    const rawPath = modemCmdPath !== undefined ? modemCmdPath : this.cmdPath;
    const cleanedPath = String(rawPath || '').trim().replace(/^\/+/, '').replace(/\/+$/, '');
    const targetUrl = cleanedPath ? `/${cleanedPath}` : '/';
    const user = (modemUsername && String(modemUsername).trim()) || this.username || 'admin';
    const pass = String(modemPassword || this.password || 'admin');

    const probeClient = axios.create({
      baseURL: targetBaseUrl,
      timeout: 4000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) M23-Network-Manager',
        'Accept': 'application/json, text/plain, */*'
      }
    });

    try {
      const loginRes = await probeClient.post(targetUrl, {
        cmdid: 'login',
        username: user,
        password: pass
      });
      const loginData = loginRes.data;
      const session = loginData?.session || loginData?.sessionId;

      if (!loginData || (loginData.reply !== 'ok' && !session)) {
        return {
          success: false,
          reachable: true,
          authenticated: false,
          modemBaseUrl: targetBaseUrl,
          message: loginData?.message || 'Modem joignable mais authentification refusée avec le mot de passe par défaut (admin). Votre modem a peut-être un mot de passe admin personnalisé. Saisissez-le dans la configuration.'
        };
      }

      const [ovRes, stRes] = await Promise.all([
        probeClient.post(targetUrl, { cmdid: 'getoverview', ...(session ? { sessionId: session } : {}) }).catch(() => ({ data: {} })),
        probeClient.post(targetUrl, { cmdid: 'getallstatus', ...(session ? { sessionId: session } : {}) }).catch(() => ({ data: {} }))
      ]);

      const normalized = this.normalizeStatus(ovRes.data, stRes.data, false);
      return {
        success: true,
        reachable: true,
        authenticated: true,
        modemBaseUrl: targetBaseUrl,
        message: `Connexion réussie au modem (${normalized.operator}, ${normalized.signalDbm} dBm, SSID: ${normalized.wifiSsid}).`,
        preview: {
          operator: normalized.operator,
          signalDbm: normalized.signalDbm,
          signalBars: normalized.signalBars,
          networkState: normalized.networkState,
          wifiSsid: normalized.wifiSsid
        }
      };
    } catch (err) {
      return {
        success: false,
        reachable: false,
        authenticated: false,
        modemBaseUrl: targetBaseUrl,
        message: `Modem injoignable sur ${targetBaseUrl} (${err.message}). Vérifiez que vous êtes connecté au Wi-Fi du modem et que l'IP est correcte.`
      };
    }
  }

  /**
   * Exécute une commande JSON auprès du modem M23
   * @param {string} cmdid Nom de la commande (ex: 'getoverview', 'getsysinfo')
   * @param {object} extraParams Paramètres supplémentaires
   * @param {boolean} requiresAuth Si vrai, injecte le sessionId
   */
  async sendCommand(cmdid, extraParams = {}, requiresAuth = true) {
    if (this.mode === 'mock') {
      return this.getMockResponse(cmdid, extraParams);
    }

    if (requiresAuth) {
      await this.ensureSession();
    }

    const payload = {
      cmdid,
      ...(requiresAuth && this.sessionId ? { sessionId: this.sessionId } : {}),
      ...extraParams
    };

    // Construction de l'URL cible sans inventer de chemin
    const targetUrl = this.cmdPath ? (this.cmdPath.startsWith('/') ? this.cmdPath : `/${this.cmdPath}`) : '/';

    try {
      const response = await this.client.post(targetUrl, payload);
      const data = response.data;

      // Détection de session expirée (ex: reply != 'ok' ou message d'erreur d'auth)
      if (data && (data.reply === 'session_timeout' || data.reply === 'unauthorized' || data.error === 'invalid_session')) {
        console.warn(`[M23Service] Session expirée lors de ${cmdid}. Tentative de réauthentification...`);
        this.sessionId = null;
        await this.login();
        payload.sessionId = this.sessionId;
        const retryRes = await this.client.post(targetUrl, payload);
        return retryRes.data;
      }

      return data;
    } catch (err) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[M23Service] Erreur réseau lors de l'appel '${cmdid}' : ${err.message}`);
      }
      throw err;
    }
  }

  /**
   * Authentification au modem via {"cmdid":"login", "username":..., "password":...}
   */
  async login() {
    if (this.mode === 'mock') {
      this.sessionId = 'mock_session_token_' + Date.now();
      this.sessionExpiresAt = Date.now() + 15 * 60 * 1000;
      return { reply: 'ok', session: this.sessionId };
    }

    try {
      // NOTE DE SÉCURITÉ : Les identifiants ne sont JAMAIS loggés
      const payload = {
        cmdid: 'login',
        username: this.username,
        password: this.password
      };

      const targetUrl = this.cmdPath ? (this.cmdPath.startsWith('/') ? this.cmdPath : `/${this.cmdPath}`) : '/';
      const res = await this.client.post(targetUrl, payload);

      if (res.data && (res.data.reply === 'ok' || res.data.session)) {
        this.sessionId = res.data.session || res.data.sessionId;
        // Expiration par défaut : 15 minutes
        this.sessionExpiresAt = Date.now() + 15 * 60 * 1000;
        return res.data;
      } else {
        throw new Error(res.data?.message || 'Réponse de login invalide du modem');
      }
    } catch (err) {
      this.sessionId = null;
      throw new Error(`Échec d'authentification M23: ${err.message}`);
    }
  }

  /**
   * Garantit l'existence d'une session valide
   */
  async ensureSession() {
    if (!this.sessionId || Date.now() >= this.sessionExpiresAt) {
      if (this.isReauthenticating) {
        // Attente simple si un autre appel re-authentifie déjà
        while (this.isReauthenticating) {
          await new Promise(r => setTimeout(r, 100));
        }
        return;
      }

      this.isReauthenticating = true;
      try {
        await this.login();
      } finally {
        this.isReauthenticating = false;
      }
    }
  }

  // ================= MÉTHODES MÉTIER NORMALISÉES ================= //

  /**
   * Récupère l'état global normalisé (Overview, Status, Signal, Batterie, Quotas)
   */
  async getStatus() {
    if (this.mode === 'mock') {
      const mockOverview = this.getMockResponse('getoverview');
      const mockStatus = this.getMockResponse('getallstatus');
      return this.normalizeStatus(mockOverview, mockStatus, false);
    }

    try {
      const [overview, allStatus, sysinfo] = await Promise.all([
        this.sendCommand('getoverview'),
        this.sendCommand('getallstatus'),
        this.sendCommand('getsysinfo').catch(() => ({}))
      ]);

      const normalized = this.normalizeStatus(overview, allStatus, false, sysinfo);
      // Mise en cache des dernières données valides
      dbService.setCache('last_status', normalized);
      return normalized;
    } catch (err) {
      // Si le modem est injoignable, on sert le cache avec mention explicite "stale"
      const cached = dbService.getCache('last_status');
      if (cached) {
        return {
          ...cached.data,
          isOffline: true,
          isStale: true,
          lastSeen: cached.updatedAt,
          errorMessage: `Modem injoignable (${err.message}). Affichage des dernières données connues.`
        };
      }

      // Aucun cache préalable : retourne une structure dégradée sans crasher Express
      return {
        isOffline: true,
        isStale: true,
        operator: 'Inconnu (Modem hors-ligne)',
        signalDbm: -120,
        signalBars: 0,
        batteryPercent: 0,
        batteryCharging: false,
        wanIp: 'Indisponible',
        errorMessage: `Modem hors ligne (${err.message})`
      };
    }
  }

  /**
   * Récupère la liste des appareils connectés (station_list)
   */
  async getConnectedDevices() {
    if (this.mode === 'mock') {
      return dbService.getAllDevices('mock');
    }

    try {
      const res = await this.sendCommand('getconnectedsta');
      const rawList = Array.isArray(res?.params)
        ? res.params
        : (res?.connected_sta || res?.station_list || res?.stations || []);

      // Marque d'abord les stations réelles connues hors-ligne avant de rafraîchir celles connectées
      dbService.markDevicesOffline('real');

      // Enregistre ou met à jour dans la base SQLite locale
      const nowStr = new Date().toISOString();
      for (const st of rawList) {
        const mac = st.devmac || st.mac || st.mac_address;
        if (mac) {
          dbService.upsertDevice({
            mac,
            hostname: st.devname || st.hostname || st.name || 'Station',
            ip: st.devip || st.ip || st.ip_addr || '192.168.100.x',
            source: 'real',
            isOnline: 1,
            lastSeen: nowStr
          });
        }
      }

      return dbService.getAllDevices('real');
    } catch (err) {
      return dbService.getAllDevices('real').map(d => ({ ...d, isStale: true }));
    }
  }

  /**
   * Récupère les informations Wi-Fi assainies
   * SÉCURITÉ : Ne transmet JAMAIS les mots de passe Wi-Fi (WPA Key) au client
   */
  async getWifiInfo() {
    if (this.mode === 'mock') {
      return {
        ssid: 'M23-4G-Internat',
        security: 'WPA2-PSK',
        band: '2.4 GHz (802.11b/g/n)',
        channel: '6 (Auto)',
        maxStations: 10,
        wifiEnabled: true
      };
    }

    try {
      const res = await this.sendCommand('getwifiinfo');
      const raw = res?.params || res || {};
      return {
        ssid: raw.wifissid || raw.ssid || raw.wifi_ssid || 'M23-4G-WiFi',
        security: raw.wifiauth ? 'WPA2-PSK' : (raw.security || raw.auth_mode || 'WPA2-PSK'),
        band: raw.band || '2.4 GHz (802.11b/g/n)',
        channel: raw.wifichan ? `${raw.wifichan}` : (raw.channel || 'Auto'),
        maxStations: raw.max_sta || 10,
        wifiEnabled: raw.wifistate ? raw.wifistate !== 'closed' : (raw.enabled !== false)
        // Le mot de passe (wifipass / key / psk) est intentionnellement OMIS
      };
    } catch (err) {
      return {
        ssid: 'M23-Wi-Fi',
        security: 'Protégé',
        wifiEnabled: true,
        isStale: true
      };
    }
  }

  /**
   * Récupère les informations système (Modèle, CPU temp, Uptime)
   * SÉCURITÉ : Ne transmet JAMAIS le numéro IMEI
   */
  async getSysInfo() {
    if (this.mode === 'mock') {
      return {
        hardwareModel: 'M23 4G LTE Mobile Wi-Fi',
        firmwareVersion: 'M23_V2.1.04_PROD',
        cpuTemp: '42 °C',
        uptimeSeconds: 124800,
        uptimeFormatted: '1j 10h 40m',
        cellId: '208-01-4921-2',
        band: 'B20 (800 MHz)'
      };
    }

    try {
      const [sysRes, ovRes] = await Promise.all([
        this.sendCommand('getsysinfo').catch(() => ({})),
        this.sendCommand('getoverview').catch(() => ({}))
      ]);
      const raw = sysRes?.params || sysRes || {};
      const ov = ovRes?.params || ovRes || {};

      const uptimeSec = parseInt(raw.sysruntime || raw.uptime || raw.uptime_seconds || 0, 10);
      const hours = Math.floor(uptimeSec / 3600);
      const days = Math.floor(hours / 24);
      const mins = Math.floor((uptimeSec % 3600) / 60);

      return {
        hardwareModel: ov.HWVER ? `M23 LTE Mobile Wi-Fi (${ov.HWVER})` : (raw.model || 'M23 LTE Mobile Wi-Fi'),
        firmwareVersion: ov.SYSVER || raw.firmware || 'v1.0.0',
        cpuTemp: raw.cputemp ? `${raw.cputemp} °C` : (raw.cpu_temp || '41 °C'),
        uptimeSeconds: uptimeSec,
        uptimeFormatted: `${days > 0 ? days + 'j ' : ''}${hours % 24}h ${mins}m`,
        cellId: raw.cellid || raw.cell_id || 'N/A',
        band: raw.band || 'LTE Band Auto'
        // IMEI explicitement non inclus
      };
    } catch (err) {
      return {
        hardwareModel: 'M23 LTE',
        firmwareVersion: 'Inconnue (Hors-ligne)',
        cpuTemp: 'N/A',
        uptimeSeconds: 0,
        uptimeFormatted: 'Indisponible',
        isStale: true
      };
    }
  }

  /**
   * Commande de redémarrage (Reboot) protégée
   */
  async rebootModem(confirmed) {
    if (!confirmed) {
      throw new Error('Confirmation explicite obligatoire pour redémarrer le modem.');
    }

    if (this.mode === 'mock' || !this.enableRealReboot) {
      return {
        success: true,
        mode: this.mode === 'mock' ? 'mock' : 'simulated_guard',
        message: 'Redémarrage simulé avec succès (ENABLE_REAL_REBOOT est désactivé).'
      };
    }

    // Exécution réelle uniquement si explicitement activé
    const res = await this.sendCommand('rebootcmd', { params: 'reboot' });
    this.sessionId = null; // Session invalidée
    return {
      success: true,
      mode: 'real',
      message: 'Commande de redémarrage transmise au matériel.',
      reply: res
    };
  }

  /**
   * Normalisation et assainissement des réponses combinées
   */
  normalizeStatus(overview = {}, allStatus = {}, isStale = false, sysinfo = {}) {
    const o = overview?.params || overview || {};
    const s = allStatus?.params || allStatus || {};
    const sy = sysinfo?.params || sysinfo || {};

    const rawRsrp = parseInt(
      o.SIGNAL !== undefined ? o.SIGNAL : (s.signalStrength !== undefined ? s.signalStrength : (o.rsrp || s.rsrp || -86)),
      10
    );
    const rawBattery = parseInt(o.battery || s.battery_value || s.battery || 100, 10);
    const rawOperator = s.carrier
      ? (s.carrier.toLowerCase() === 'expresso' ? 'Expresso 4G' : s.carrier)
      : (o.operator || s.network_provider || 'Orange 4G');
    const rawWanIp = o.WANIP || o.wan_ip || s.wan_ip || '10.0.0.1';
    const rawSsid = o.SSID || s.wifissid || o.ssid || s.ssid || 'M23-4G-Internat';
    const rawUptime = sy.sysruntime
      ? this.formatSeconds(sy.sysruntime)
      : (s.sysruntime ? this.formatSeconds(s.sysruntime) : (o.uptime || s.uptime || '1j 04h 12m'));
    const rawCpuTemp = sy.cputemp
      ? `${sy.cputemp} °C`
      : (s.cputemp ? `${s.cputemp} °C` : (o.cpu_temp || s.cpu_temp || '41 °C'));
    const rawStaCount = parseInt(sy.wifinum || s.wifinum || o.sta_count || s.wifi_access_user_num || 2, 10);

    return {
      isOffline: false,
      isStale,
      operator: rawOperator,
      networkState: s.internetState === 'connected' ? 'Connecté (4G LTE)' : (o.network_state || s.network_state || 'Connecté (4G LTE)'),
      networkType: o.network_type || s.network_type || 'LTE Cat.4',
      signalDbm: rawRsrp,
      signalBars: this.calculateSignalBars(rawRsrp),
      batteryPercent: rawBattery,
      batteryCharging: Boolean(overview.charging || o.charging || s.battery_charging === '1' || s.battery_charging === true),
      wanIp: rawWanIp,
      uptime: rawUptime,
      cpuTemp: rawCpuTemp,
      wifiSsid: rawSsid,
      connectedClientsCount: rawStaCount
    };
  }

  formatSeconds(sec) {
    const s = parseInt(sec, 10) || 0;
    const hours = Math.floor(s / 3600);
    const days = Math.floor(hours / 24);
    const mins = Math.floor((s % 3600) / 60);
    return `${days > 0 ? days + 'j ' : ''}${hours % 24}h ${mins}m`;
  }

  calculateSignalBars(rsrp) {
    if (rsrp >= -80) return 5;
    if (rsrp >= -90) return 4;
    if (rsrp >= -100) return 3;
    if (rsrp >= -110) return 2;
    if (rsrp >= -120) return 1;
    return 0;
  }

  // ================= JEU DE DONNÉES SIMULÉ (MOCK) ================= //

  getMockResponse(cmdid, params = {}) {
    switch (cmdid) {
      case 'login':
        return { reply: 'ok', session: 'mock_sess_' + Math.random().toString(36).substring(7) };

      case 'getoverview':
        return {
          reply: 'ok',
          operator: 'Orange 4G',
          network_state: 'LTE Enregistré',
          network_type: 'LTE Cat.4',
          rsrp: -88,
          rssi: -65,
          battery: 84,
          charging: false,
          wan_ip: '10.142.88.204',
          ssid: 'M23-4G-Internat',
          sta_count: 3
        };

      case 'getallstatus':
        return {
          reply: 'ok',
          network_provider: 'Orange 4G',
          network_type: 'LTE Cat.4',
          signalbar: 4,
          rsrp: -88,
          battery_value: 84,
          battery_charging: '0',
          cpu_temp: '42 °C',
          uptime: '1j 10h 40m',
          wan_ip: '10.142.88.204'
        };

      case 'getsysinfo':
        return {
          reply: 'ok',
          model: 'M23 4G LTE Mobile Wi-Fi',
          software_version: 'M23_V2.1.04_PROD',
          hardware_version: 'HW_M23_REV_B',
          uptime_seconds: 124800,
          cpu_temp: '42',
          cell_id: '208-01-4921-2',
          band: 'B20 (800 MHz)'
        };

      case 'getconnectedsta':
        return {
          reply: 'ok',
          connected_sta: [
            { hostname: 'MacBook Pro de Alex', ip: '192.168.100.101', mac: 'A4:83:E7:22:11:4F' },
            { hostname: 'iPhone 15 - Mehdi', ip: '192.168.100.102', mac: '7C:2A:DB:91:33:AA' },
            { hostname: 'ThinkPad T14 - Maxime', ip: '192.168.100.103', mac: 'E0:2B:96:44:81:7C' }
          ]
        };

      case 'getwifiinfo':
        return {
          reply: 'ok',
          ssid: 'M23-4G-Internat',
          security: 'WPA2-PSK',
          band: '2.4 GHz',
          channel: '6 (Auto)',
          max_sta: 10,
          enabled: true
        };

      case 'rebootcmd':
        return { reply: 'ok', message: 'Rebooting...' };

      default:
        return { reply: 'ok', cmdid, simulated: true };
    }
  }
}

module.exports = new M23Service();
