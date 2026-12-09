import React, { useState, useEffect, useMemo } from 'react';
import {
  Wifi,
  Battery,
  BatteryCharging,
  Signal,
  Smartphone,
  MessageSquare,
  Shield,
  Activity,
  RotateCcw,
  AlertTriangle,
  Send,
  Sliders,
  CheckCircle2,
  XCircle,
  Users,
  HardDrive,
  Calendar,
  Zap,
  Info,
  Clock,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Search,
  Filter,
  Cpu,
  Radio,
  Server,
  Settings,
  Flame,
  TrendingUp,
  Tv,
  Video,
  Music,
  Globe,
  RefreshCw,
  Lock,
  ChevronRight
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';

export default function App() {
  // Navigation
  const [activeTab, setActiveTab] = useState('overview');

  // Thème sombre / clair
  const [darkMode, setDarkMode] = useState(true);

  // Masquage de l'IP WAN pour confidentialité
  const [showWanIp, setShowWanIp] = useState(false);

  // Données de l'API Express
  const [status, setStatus] = useState(null);
  const [systemInfo, setSystemInfo] = useState(null);
  const [wifiInfo, setWifiInfo] = useState(null);
  const [usage, setUsage] = useState(null);
  const [history, setHistory] = useState([]);
  const [devices, setDevices] = useState([]);
  const [smsData, setSmsData] = useState({ sms: [], realSmsEnabled: false });
  const [appSettings, setAppSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Modale Reboot
  const [showRebootModal, setShowRebootModal] = useState(false);
  const [rebooting, setRebooting] = useState(false);

  // Formulaire SMS
  const [smsRecipient, setSmsRecipient] = useState('555');
  const [smsMessage, setSmsMessage] = useState('SOLDE');
  const [sendingSms, setSendingSms] = useState(false);

  // Filtre et recherche appareils
  const [deviceSearch, setDeviceSearch] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('all');

  // Formulaire de configuration du modem (IP, mode, identifiants)
  const [modemMode, setModemMode] = useState('mock');
  const [modemIp, setModemIp] = useState('http://192.168.100.1');
  const [modemCmdPath, setModemCmdPath] = useState('himiapi/json');
  const [modemUsername, setModemUsername] = useState('admin');
  const [modemPassword, setModemPassword] = useState('');
  const [showModemPwd, setShowModemPwd] = useState(false);
  const [testingModem, setTestingModem] = useState(false);
  const [savingModem, setSavingModem] = useState(false);
  const [modemTestResult, setModemTestResult] = useState(null);
  const [modemFormInit, setModemFormInit] = useState(false);

  // Formulaire de configuration du forfait & utilisateurs
  const [planTotalGB, setPlanTotalGB] = useState('100');
  const [planUserCount, setPlanUserCount] = useState('3');
  const [planDailyQuotaGB, setPlanDailyQuotaGB] = useState('3.33');
  const [planDailyWarningGB, setPlanDailyWarningGB] = useState('3');
  const [planUserNames, setPlanUserNames] = useState('Utilisateur 1, Utilisateur 2, Utilisateur 3');
  const [savingPlan, setSavingPlan] = useState(false);
  const [planFormInit, setPlanFormInit] = useState(false);

  // Notification Toast Helper
  const showNotification = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Chargement des données périodique (toutes les 4 secondes)
  const fetchAllData = async () => {
    try {
      const [stRes, sysRes, wifiRes, useRes, histRes, devRes, smsRes, setRes] = await Promise.all([
        fetch('/api/status').then(r => r.json()),
        fetch('/api/system').then(r => r.json()),
        fetch('/api/wifi').then(r => r.json()),
        fetch('/api/usage').then(r => r.json()),
        fetch('/api/history').then(r => r.json()),
        fetch('/api/devices').then(r => r.json()),
        fetch('/api/sms').then(r => r.json()),
        fetch('/api/settings').then(r => r.json())
      ]);

      setStatus(stRes);
      setSystemInfo(sysRes);
      setWifiInfo(wifiRes);
      setUsage(useRes);
      setHistory(Array.isArray(histRes) ? histRes : []);
      setDevices(Array.isArray(devRes) ? devRes : []);
      setSmsData(smsRes || { sms: [], realSmsEnabled: false });
      setAppSettings(setRes);

      if (!modemFormInit && setRes?.system) {
        setModemMode(setRes.system.mode || 'mock');
        setModemIp(setRes.system.modemBaseUrl || 'http://192.168.100.1');
        setModemCmdPath(setRes.system.rawModemCmdPath !== undefined ? setRes.system.rawModemCmdPath : 'himiapi/json');
        setModemUsername(setRes.system.modemUsername || 'admin');
        setModemFormInit(true);
      }

      if (!planFormInit && setRes?.settings) {
        const s = setRes.settings;
        setPlanTotalGB(String(s.totalQuotaGB || '100'));
        setPlanUserCount(String(s.userCount || '3'));
        setPlanDailyQuotaGB(String(s.dailyQuotaGB || '3.33'));
        setPlanDailyWarningGB(String(s.dailyWarningGB || '3'));
        if (s.userNames) {
          try {
            const parsed = JSON.parse(s.userNames);
            if (Array.isArray(parsed)) setPlanUserNames(parsed.join(', '));
          } catch {
            setPlanUserNames(String(s.userNames));
          }
        }
        setPlanFormInit(true);
      }
    } catch (err) {
      console.error('Erreur synchronisation API proxy:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
    const interval = setInterval(fetchAllData, 4000);
    return () => clearInterval(interval);
  }, []);

  // Gestion du thème
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Actions matérielles et sécurité
  const handleBlockMac = async (mac) => {
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(mac)}/block`, { method: 'POST' }).then(r => r.json());
      showNotification(res.message || `Appareil ${mac} bloqué.`, 'success');
      fetchAllData();
    } catch (e) {
      showNotification('Échec du blocage MAC', 'error');
    }
  };

  const handleUnblockMac = async (mac) => {
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(mac)}/unblock`, { method: 'POST' }).then(r => r.json());
      showNotification(res.message || `Appareil ${mac} débloqué.`, 'success');
      fetchAllData();
    } catch (e) {
      showNotification('Échec du déblocage MAC', 'error');
    }
  };

  const handleSendSms = async (e) => {
    if (e) e.preventDefault();
    if (!smsRecipient || !smsMessage) return;
    setSendingSms(true);
    try {
      const res = await fetch('/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient: smsRecipient, message: smsMessage })
      }).then(r => r.json());

      showNotification(res.message || 'SMS transmis avec succès.', 'success');
      setSmsMessage('');
      setTimeout(fetchAllData, 1500);
    } catch (e) {
      showNotification('Erreur envoi SMS', 'error');
    } finally {
      setSendingSms(false);
    }
  };

  const handleReboot = async () => {
    setRebooting(true);
    try {
      const res = await fetch('/api/actions/reboot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true })
      }).then(r => r.json());

      showNotification(res.message || 'Redémarrage lancé.', 'success');
      setShowRebootModal(false);
    } catch (e) {
      showNotification('Erreur lors du redémarrage', 'error');
    } finally {
      setRebooting(false);
    }
  };

  const handleAssignDeviceUser = async (mac, userAssigned) => {
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(mac)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userAssigned })
      }).then(r => r.json());
      if (res.success) {
        showNotification(`Appareil attribué à ${userAssigned}.`, 'success');
        fetchAllData();
      }
    } catch {
      showNotification('Erreur lors de l\'attribution de l\'appareil', 'error');
    }
  };

  const handleTestModemConnection = async () => {
    setTestingModem(true);
    setModemTestResult(null);
    try {
      const res = await fetch('/api/settings/modem/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modemBaseUrl: modemIp,
          modemCmdPath,
          modemUsername,
          modemPassword
        })
      }).then(r => r.json());
      setModemTestResult(res);
    } catch {
      setModemTestResult({
        success: false,
        message: 'Impossible de contacter le serveur proxy local.'
      });
    } finally {
      setTestingModem(false);
    }
  };

  const handleSaveModemConfig = async (e, overrideMode = null) => {
    if (e) e.preventDefault();
    const targetMode = overrideMode || modemMode;
    setSavingModem(true);
    try {
      const res = await fetch('/api/settings/modem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: targetMode,
          modemBaseUrl: modemIp,
          modemCmdPath,
          modemUsername,
          modemPassword
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showNotification(data.message || 'Configuration du modem invalide.', 'error');
      } else {
        setModemMode(targetMode);
        setModemPassword('');
        showNotification(data.message || 'Configuration du modem appliquée.', 'success');
        await fetchAllData();
      }
    } catch {
      showNotification('Erreur lors de la sauvegarde du modem.', 'error');
    } finally {
      setSavingModem(false);
    }
  };

  const handleSavePlanSettings = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const namesList = planUserNames
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalQuotaGB: Number(planTotalGB),
          userCount: Number(planUserCount),
          dailyQuotaGB: Number(planDailyQuotaGB),
          dailyWarningGB: Number(planDailyWarningGB),
          userNames: namesList
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showNotification(data.error || 'Paramètres de forfait invalides.', 'error');
      } else {
        showNotification('Paramètres du forfait et utilisateurs mis à jour.', 'success');
        await fetchAllData();
      }
    } catch {
      showNotification('Erreur lors de la mise à jour du forfait.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  // Filtrage des appareils
  const filteredDevices = useMemo(() => {
    return devices.filter(d => {
      const matchSearch =
        (d.hostname || '').toLowerCase().includes(deviceSearch.toLowerCase()) ||
        (d.ip || '').includes(deviceSearch) ||
        (d.mac || '').toLowerCase().includes(deviceSearch.toLowerCase()) ||
        (d.userAssigned || '').toLowerCase().includes(deviceSearch.toLowerCase());

      if (!matchSearch) return false;
      if (deviceFilter === 'online') return d.isBlocked === 0;
      if (deviceFilter === 'blocked') return d.isBlocked === 1;
      return true;
    });
  }, [devices, deviceSearch, deviceFilter]);

  // Données d'usage calculées
  const dailyUsedGB = usage?.dailyUsedGB ?? 2.74;
  const dailyQuotaGB = usage?.dailyQuotaGB ?? 3.33;
  const dailyWarningGB = usage?.dailyWarningGB ?? 3.0;
  const remainingDailyGB = usage?.remainingDailyGB ?? 0.59;
  const totalPlanGB = usage?.totalPlanGB ?? 100;
  const monthlyUsedGB = usage?.monthlyUsedGB ?? 41.8;
  const remainingPlanGB = usage?.remainingPlanGB ?? 58.2;
  const userCount = usage?.userCount ?? 3;
  const quotaPerUserGB = usage?.quotaPerUserGB ?? +(dailyQuotaGB / userCount).toFixed(2);
  const userNames = usage?.userNames ?? ['Utilisateur 1', 'Utilisateur 2', 'Utilisateur 3'];

  // Calculateur d'activités (heures restantes selon remainingDailyGB)
  const remainingHours = useMemo(() => {
    const rem = Math.max(0, remainingDailyGB);
    return {
      hdStreaming: (rem / 3.0).toFixed(1),
      sdStreaming: (rem / 1.0).toFixed(1),
      videoCall: (rem / 0.8).toFixed(1),
      webSocial: (rem / 0.2).toFixed(1),
      music: (rem / 0.1).toFixed(1)
    };
  }, [remainingDailyGB]);

  // Alerte quota journalier
  const isOverWarningThreshold = dailyUsedGB >= dailyWarningGB;
  const isDailyOverQuota = dailyUsedGB >= dailyQuotaGB;

  // Statistiques analytics
  const analyticsStats = useMemo(() => {
    if (!history.length) return { avg: 2.8, peak: 4.2, peakDate: 'N/A' };
    const sum = history.reduce((acc, h) => acc + (h.totalGB || 0), 0);
    const avg = +(sum / history.length).toFixed(2);
    let peak = 0;
    let peakDate = '';
    history.forEach(h => {
      if (h.totalGB > peak) {
        peak = h.totalGB;
        peakDate = h.date;
      }
    });
    return { avg, peak, peakDate };
  }, [history]);

  if (loading && !status) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-semibold text-slate-400">Connexion à M23 Network Manager...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex ${darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'} transition-colors duration-200`}>
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl bg-slate-900/95 border border-slate-700/80 text-white backdrop-blur-md animate-in fade-in slide-in-from-top-4">
          {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Info className="w-5 h-5 text-sky-400" />}
          <span className="text-xs font-semibold">{toast.message}</span>
        </div>
      )}

      {/* BARRE LATÉRALE DE NAVIGATION (SIDEBAR) */}
      <aside className={`w-64 border-r flex flex-col justify-between shrink-0 p-4 ${
        darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
      }`}>
        <div>
          {/* Logo & Titre Produit */}
          <div className="flex items-center gap-3 px-3 py-3 mb-6">
            <div className="p-2.5 bg-gradient-to-tr from-sky-600 to-indigo-600 rounded-2xl shadow-md shadow-sky-500/20 text-white">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-sm tracking-tight">M23 Network Manager</h1>
              <p className="text-[11px] text-slate-400 font-medium">Forfait {totalPlanGB} Go • {userCount} Pers.</p>
            </div>
          </div>

          {/* Liens de navigation */}
          <nav className="space-y-1 text-xs font-semibold">
            {[
              { id: 'overview', label: 'Vue d\'Ensemble', icon: Activity },
              { id: 'usage', label: 'Gestion Forfait & Quotas', icon: HardDrive },
              { id: 'analytics', label: 'Historique & Analytics', icon: TrendingUp },
              { id: 'devices', label: 'Appareils Connectés', icon: Smartphone, badge: devices.length },
              { id: 'sms', label: 'Gestionnaire SMS 4G', icon: MessageSquare, badge: smsData.sms.length },
              { id: 'simulator', label: 'Calculateur d\'Usage', icon: Sliders },
              { id: 'wifi', label: 'Paramètres Wi-Fi', icon: Wifi },
              { id: 'system', label: 'Système & Matériel', icon: Server },
              { id: 'settings', label: 'Connexion & Réglages', icon: Settings }
            ].map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition ${
                    isActive
                      ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/30 font-bold'
                      : darkMode
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-sky-700 text-white' : darkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Sidebar : Mode Modem & Thème */}
        <div className="pt-4 border-t border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Thème</span>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-1.5 rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700 text-amber-400' : 'bg-slate-200 border-slate-300 text-slate-700'}`}
              title="Basculer Mode Clair / Sombre"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full text-left p-3 rounded-xl border text-[11px] transition hover:opacity-90 ${
              status?.isOffline
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : status?.isStale
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
            title="Cliquer pour configurer l'IP du modem"
          >
            <div className="flex items-center justify-between gap-1.5 font-bold mb-1">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${status?.isOffline ? 'bg-rose-500' : 'bg-emerald-400 animate-pulse'}`}></span>
                {status?.isOffline ? 'Modem Déconnecté' : appSettings?.system?.mode === 'mock' ? 'Mode MOCK (Démo)' : 'Modem M23 LIVE'}
              </div>
              <Settings className="w-3.5 h-3.5 opacity-70" />
            </div>
            <p className="text-[10px] text-slate-400 leading-tight font-mono truncate">
              {appSettings?.system?.modemBaseUrl || 'http://192.168.100.1'}
            </p>
            <span className="text-[10px] text-sky-400 font-semibold mt-1 inline-block">
              Changer IP / Mode →
            </span>
          </button>
        </div>
      </aside>

      {/* CONTENU PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Header Supérieur */}
        <header className={`border-b px-6 py-3.5 sticky top-0 z-30 flex items-center justify-between backdrop-blur-md ${
          darkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-slate-200'
        }`}>
          {/* Métriques d'état rapide */}
          <div className="flex items-center gap-6">
            {/* Opérateur & Réseau */}
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-sky-400" />
              <div className="text-xs">
                <span className="font-bold">{status?.operator || 'Orange 4G'}</span>
                <span className="text-slate-400 text-[10px] block font-mono">{status?.networkType || 'LTE Cat.4'}</span>
              </div>
            </div>

            {/* Signal 4G */}
            <div className="flex items-center gap-2">
              <div className="flex items-end gap-0.5 h-4">
                {[1, 2, 3, 4, 5].map((b) => (
                  <div
                    key={b}
                    className={`w-1 rounded-sm ${b <= (status?.signalBars || 4) ? 'bg-sky-400' : 'bg-slate-700'}`}
                    style={{ height: `${b * 20}%` }}
                  />
                ))}
              </div>
              <span className="text-xs font-mono font-semibold text-slate-300">{status?.signalDbm || -88} dBm</span>
            </div>

            {/* Batterie */}
            <div className="flex items-center gap-2">
              {status?.batteryCharging ? (
                <BatteryCharging className="w-4 h-4 text-emerald-400 animate-pulse" />
              ) : (
                <Battery className={`w-4 h-4 ${(status?.batteryPercent || 82) > 25 ? 'text-emerald-400' : 'text-amber-400'}`} />
              )}
              <span className="text-xs font-semibold">{status?.batteryPercent || 82}%</span>
            </div>
          </div>

          {/* Actions Header */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab('settings')}
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                darkMode ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-200' : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-800'
              }`}
              title="Configurer l'adresse IP et les identifiants du modem"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span className="font-mono">{(appSettings?.system?.modemBaseUrl || 'http://192.168.100.1').replace(/^https?:\/\//, '')}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                appSettings?.system?.mode === 'real'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-amber-500/15 text-amber-400'
              }`}>
                {appSettings?.system?.mode === 'real' ? 'LIVE' : 'MOCK'}
              </span>
            </button>

            <button
              onClick={fetchAllData}
              className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                darkMode ? 'bg-slate-900 border-slate-800 hover:bg-slate-800' : 'bg-slate-100 border-slate-200 hover:bg-slate-200'
              }`}
              title="Rafraîchir les métriques"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {/* Bouton Reboot avec protection */}
            <button
              onClick={() => setShowRebootModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/30 text-rose-400 font-bold text-xs flex items-center gap-2 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reboot M23
            </button>
          </div>
        </header>

        {/* BANNIÈRE MODEM HORS LIGNE / INJOIGNABLE */}
        {status?.isOffline && (
          <div className="bg-rose-500/10 border-b border-rose-500/30 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200">
            <div className="flex items-center gap-2 font-semibold">
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                {status.errorMessage || `Modem injoignable sur ${appSettings?.system?.modemBaseUrl || 'http://192.168.100.1'}.`}
              </span>
            </div>
            <button
              onClick={() => setActiveTab('settings')}
              className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold"
            >
              Configurer mon IP Modem
            </button>
          </div>
        )}

        {/* ALERTE DÉPASSEMENT QUOTA */}
        {isOverWarningThreshold && (
          <div className="bg-amber-500/10 border-b border-amber-500/30 px-6 py-2.5 flex items-center justify-between text-xs text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isDailyOverQuota
                  ? `Dépassement du quota journalier : ${dailyUsedGB} Go consommés aujourd'hui sur l'objectif de ${dailyQuotaGB} Go !`
                  : `Seuil d'alerte atteint : ${dailyUsedGB} Go consommés sur ${dailyQuotaGB} Go journaliers (seuil fixé à ${dailyWarningGB} Go).`}
              </span>
            </div>
            <button
              onClick={() => setActiveTab('simulator')}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold"
            >
              Conseils Mode Éco
            </button>
          </div>
        )}

        {/* CORPS DE PAGE */}
        <main className="p-6 space-y-6">
          {/* ================= 1. OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Grille des cartes récapitulatives */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Carte 1 : Forfait Global */}
                <div className={`p-5 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Forfait {totalPlanGB} Go</span>
                    <HardDrive className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="text-2xl font-extrabold tracking-tight mb-1">
                    {monthlyUsedGB} <span className="text-xs font-semibold text-slate-400">/ {totalPlanGB} Go</span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-2 my-2 overflow-hidden">
                    <div className="bg-sky-500 h-full rounded-full" style={{ width: `${Math.min(100, (monthlyUsedGB / totalPlanGB) * 100)}%` }}></div>
                  </div>
                  <span className="text-[11px] text-emerald-400 font-semibold">{remainingPlanGB} Go restants ce mois-ci</span>
                </div>

                {/* Carte 2 : Quota Aujourd'hui */}
                <div className={`p-5 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Quota Aujourd'hui</span>
                    <Calendar className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-extrabold tracking-tight mb-1">
                    {dailyUsedGB} <span className="text-xs font-semibold text-slate-400">/ {dailyQuotaGB} Go</span>
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-2 my-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isOverWarningThreshold ? 'bg-rose-500' : 'bg-emerald-400'}`}
                      style={{ width: `${Math.min(100, (dailyUsedGB / dailyQuotaGB) * 100)}%` }}
                    ></div>
                  </div>
                  <span className={`text-[11px] font-semibold ${isDailyOverQuota ? 'text-rose-400' : 'text-slate-400'}`}>
                    {isDailyOverQuota ? 'Quota dépassé' : `${remainingDailyGB} Go de marge`}
                  </span>
                </div>

                {/* Carte 3 : IP WAN (avec option masquage) */}
                <div className={`p-5 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Adresse IP WAN</span>
                    <button
                      onClick={() => setShowWanIp(!showWanIp)}
                      className="text-slate-400 hover:text-slate-200"
                      title={showWanIp ? 'Masquer l\'adresse IP' : 'Afficher l\'adresse IP'}
                    >
                      {showWanIp ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="text-xl font-mono font-bold tracking-tight mb-1">
                    {showWanIp ? status?.wanIp || '10.142.88.204' : '•••.•••.•••.•••'}
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">SSID : {status?.wifiSsid || 'M23-4G-Internat'}</span>
                </div>

                {/* Carte 4 : Uptime & Température */}
                <div className={`p-5 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Uptime & Matériel</span>
                    <Flame className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-extrabold tracking-tight mb-1">
                    {systemInfo?.cpuTemp || '42 °C'}
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">Uptime : {systemInfo?.uptimeFormatted || '1j 10h 40m'}</span>
                </div>
              </div>

              {/* État matériel détaillé */}
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                  <Server className="w-4 h-4 text-sky-400" />
                  Paramètres Réseau du Modem M23
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div className="p-3 bg-slate-950/50 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Modèle</span>
                    <span className="font-semibold text-white">{systemInfo?.hardwareModel || 'M23 4G LTE'}</span>
                  </div>
                  <div className="p-3 bg-slate-950/50 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Cell ID</span>
                    <span className="font-mono text-white">{systemInfo?.cellId || '208-01-4921-2'}</span>
                  </div>
                  <div className="p-3 bg-slate-950/50 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Bande LTE</span>
                    <span className="font-semibold text-white">{systemInfo?.band || 'B20 (800 MHz)'}</span>
                  </div>
                  <div className="p-3 bg-slate-950/50 rounded-xl border border-slate-800/80">
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Stations Connectées</span>
                    <span className="font-semibold text-emerald-400">{devices.filter(d => !d.isBlocked).length} actives</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 2. DATA MANAGEMENT ================= */}
          {activeTab === 'usage' && (
            <div className="space-y-6">
              {/* 3 Grands Indicateurs */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">1. Forfait Total Mensuel</span>
                  <div className="text-3xl font-extrabold mb-1">{monthlyUsedGB} <span className="text-sm font-semibold text-slate-400">/ {totalPlanGB} Go</span></div>
                  <div className="w-full bg-slate-800 rounded-full h-3 my-3 overflow-hidden">
                    <div className="bg-gradient-to-r from-sky-500 to-indigo-500 h-full rounded-full" style={{ width: `${Math.min(100, (monthlyUsedGB / totalPlanGB) * 100)}%` }}></div>
                  </div>
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>{Math.round((monthlyUsedGB / totalPlanGB) * 100)}% consommé</span>
                    <span>{analyticsStats.avg > 0 ? Math.max(0, Math.floor(remainingPlanGB / analyticsStats.avg)) : 0} jours estimés</span>
                  </div>
                </div>

                <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">2. Quota Quotidien ({userCount} Pers.)</span>
                  <div className="text-3xl font-extrabold mb-1">{dailyUsedGB} <span className="text-sm font-semibold text-slate-400">/ {dailyQuotaGB} Go</span></div>
                  <div className="w-full bg-slate-800 rounded-full h-3 my-3 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isOverWarningThreshold ? 'bg-rose-500' : 'bg-emerald-400'}`}
                      style={{ width: `${Math.min(100, (dailyUsedGB / dailyQuotaGB) * 100)}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Objectif : ~{quotaPerUserGB} Go / personne</span>
                    <span className={isOverWarningThreshold ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                      {remainingDailyGB > 0 ? `Reste ${remainingDailyGB} Go` : 'Épuisé'}
                    </span>
                  </div>
                </div>

                <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">3. Solde de Données Restant</span>
                  <div className="text-3xl font-extrabold text-emerald-400 mb-1">{remainingPlanGB} Go</div>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                    À ce rythme ({analyticsStats.avg} Go/jour en moyenne), le forfait tiendra encore <strong>{analyticsStats.avg > 0 ? Math.floor(remainingPlanGB / analyticsStats.avg) : '∞'} jours</strong> sans recharge.
                  </p>
                </div>
              </div>

              {/* Attribution aux utilisateurs */}
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-400" />
                    Répartition par Utilisateur (Attribution Manuelle)
                  </h3>
                  <button
                    onClick={() => setActiveTab('settings')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-semibold"
                  >
                    Modifier les noms / quotas →
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(usage?.roommates || userNames.map(name => ({ name, usedGB: 0, sharePercent: 0 }))).map((rm, idx) => (
                    <div key={idx} className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-bold text-sm text-white">{rm.name}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-sky-500/10 text-sky-400 font-bold">{rm.usedGB} Go</span>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-1.5 my-2">
                        <div className="bg-sky-500 h-full rounded-full" style={{ width: `${rm.sharePercent}%` }}></div>
                      </div>
                      <span className="text-[10px] text-slate-500">{rm.sharePercent}% du trafic d'aujourd'hui</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= 3. ANALYTICS (RECHARTS) ================= */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              {/* Carte des chiffres clés */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <span className="text-slate-400 font-bold block mb-1">Moyenne Quotidienne</span>
                  <div className="text-2xl font-extrabold text-white">{analyticsStats.avg} Go / jour</div>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <span className="text-slate-400 font-bold block mb-1">Pic de Consommation Max</span>
                  <div className="text-2xl font-extrabold text-rose-400">{analyticsStats.peak} Go <span className="text-xs text-slate-500">({analyticsStats.peakDate})</span></div>
                </div>
                <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
                  <span className="text-slate-400 font-bold block mb-1">Plafond Quota Référentiel</span>
                  <div className="text-2xl font-extrabold text-amber-400">{dailyQuotaGB} Go / jour</div>
                </div>
              </div>

              {/* Graphique Recharts 30 Jours */}
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h3 className="text-sm font-bold">Évolution de la Consommation (30 Derniers Jours)</h3>
                    <p className="text-xs text-slate-400">Ligne pointillée jaune = quota cible de {dailyQuotaGB} Go/jour</p>
                  </div>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorGB" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0284c7" stopOpacity={0.6} />
                          <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                      <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} tickFormatter={v => v.slice(5)} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px' }}
                        formatter={(val) => [`${val} Go`, 'Consommation']}
                      />
                      <ReferenceLine y={dailyQuotaGB} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: `Quota ${dailyQuotaGB} Go`, fill: '#fbbf24', fontSize: 10 }} />
                      <Area type="monotone" dataKey="totalGB" stroke="#38bdf8" strokeWidth={2} fillOpacity={1} fill="url(#colorGB)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* ================= 4. CONNECTED DEVICES ================= */}
          {activeTab === 'devices' && (
            <div className="space-y-6">
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Shield className="w-4 h-4 text-emerald-400" />
                      Appareils Connectés & Filtrage MAC
                    </h3>
                    <p className="text-xs text-slate-400">Surveillance des stations et blocage Wi-Fi</p>
                  </div>

                  {/* Recherche & Filtre */}
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Rechercher nom, IP, MAC..."
                        value={deviceSearch}
                        onChange={e => setDeviceSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <select
                      value={deviceFilter}
                      onChange={e => setDeviceFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none"
                    >
                      <option value="all">Tous ({devices.length})</option>
                      <option value="online">Autorisés</option>
                      <option value="blocked">Bloqués</option>
                    </select>
                  </div>
                </div>

                {/* Tableau */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/70 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-4">Nom de l'Appareil</th>
                        <th className="py-3 px-4">Colocataire</th>
                        <th className="py-3 px-4">Adresse IP</th>
                        <th className="py-3 px-4">Adresse MAC</th>
                        <th className="py-3 px-4">Dernière Détection</th>
                        <th className="py-3 px-4">Statut</th>
                        <th className="py-3 px-4 text-right">Action Filtrage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-medium">
                      {filteredDevices.map(dev => (
                        <tr key={dev.mac} className="hover:bg-slate-800/40 transition">
                          <td className="py-3 px-4 font-semibold text-white">{dev.hostname}</td>
                          <td className="py-3 px-4">
                            <select
                              value={dev.userAssigned || 'Non assigné'}
                              onChange={e => handleAssignDeviceUser(dev.mac, e.target.value)}
                              className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-sky-400 font-bold text-xs focus:outline-none focus:border-sky-500"
                            >
                              <option value="Non assigné">Non assigné</option>
                              {userNames.map((u, i) => (
                                <option key={i} value={u}>{u}</option>
                              ))}
                              {dev.userAssigned && !userNames.includes(dev.userAssigned) && dev.userAssigned !== 'Non assigné' && (
                                <option value={dev.userAssigned}>{dev.userAssigned}</option>
                              )}
                            </select>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-400">{dev.ip}</td>
                          <td className="py-3 px-4 font-mono text-slate-400">{dev.mac}</td>
                          <td className="py-3 px-4 text-slate-400">{dev.lastSeen ? dev.lastSeen.slice(0, 16).replace('T', ' ') : 'N/A'}</td>
                          <td className="py-3 px-4">
                            {dev.isBlocked ? (
                              <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 font-bold">Bloqué</span>
                            ) : dev.isOnline === 0 ? (
                              <span className="px-2 py-0.5 rounded bg-slate-700/30 text-slate-400 border border-slate-700 font-bold">Hors-ligne</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">Connecté</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {dev.isBlocked ? (
                              <button
                                onClick={() => handleUnblockMac(dev.mac)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition shadow-sm"
                              >
                                Débloquer
                              </button>
                            ) : (
                              <button
                                onClick={() => handleBlockMac(dev.mac)}
                                className="px-3 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-bold transition shadow-sm"
                              >
                                Bloquer MAC
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= 5. SMS 4G ================= */}
          {activeTab === 'sms' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Envoi SMS */}
              <div className={`p-6 rounded-2xl border h-fit ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold flex items-center gap-2 mb-2">
                  <Send className="w-4 h-4 text-sky-400" />
                  Envoyer une Commande SMS
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Interrogation du solde forfait ou envoi de recharge vers le numéro de l'opérateur.
                </p>

                <div className="flex gap-2 mb-4">
                  <button onClick={() => { setSmsRecipient('555'); setSmsMessage('SOLDE'); }} className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold border border-slate-700">
                    Solde (555)
                  </button>
                  <button onClick={() => { setSmsRecipient('888'); setSmsMessage('CONSO'); }} className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold border border-slate-700">
                    Conso (888)
                  </button>
                </div>

                <form onSubmit={handleSendSms} className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Destinataire :</label>
                    <input
                      type="text"
                      value={smsRecipient}
                      onChange={e => setSmsRecipient(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Message :</label>
                    <textarea
                      rows={3}
                      value={smsMessage}
                      onChange={e => setSmsMessage(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingSms}
                    className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingSms ? 'Envoi...' : 'Transmettre SMS'}
                  </button>
                </form>
              </div>

              {/* Boîte de réception */}
              <div className={`lg:col-span-2 p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold flex items-center gap-2 mb-4">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                  Boîte de Réception ({smsData.sms.length})
                </h3>
                <div className="space-y-3">
                  {smsData.sms.map(msg => (
                    <div key={msg.id} className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-bold text-xs text-sky-400">{msg.sender}</span>
                        <span className="text-[10px] text-slate-500">{msg.date}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed font-sans">{msg.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= 6. CALCULATEUR D'USAGE ================= */}
          {activeTab === 'simulator' && (
            <div className="space-y-6">
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-purple-400" />
                  Simulateur d'Usage & Activités Restantes Aujourd'hui
                </h3>
                <p className="text-xs text-slate-400 mb-6">
                  Estimation du temps d'activité possible avec les <strong className="text-emerald-400 font-bold">{remainingDailyGB} Go</strong> restants aujourd'hui sur l'objectif de {dailyQuotaGB} Go.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl">
                    <Tv className="w-5 h-5 text-rose-400 mb-2" />
                    <h4 className="font-bold text-xs text-white">Streaming HD 1080p</h4>
                    <p className="text-[10px] text-slate-400 mb-2">Netflix, Prime Video (~3 Go/h)</p>
                    <div className="text-2xl font-extrabold text-rose-400">{remainingHours.hdStreaming} h</div>
                    <span className="text-[10px] text-slate-500">restantes</span>
                  </div>

                  <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl">
                    <Video className="w-5 h-5 text-amber-400 mb-2" />
                    <h4 className="font-bold text-xs text-white">Streaming SD 480p</h4>
                    <p className="text-[10px] text-slate-400 mb-2">YouTube, Twitch (~1 Go/h)</p>
                    <div className="text-2xl font-extrabold text-amber-400">{remainingHours.sdStreaming} h</div>
                    <span className="text-[10px] text-slate-500">restantes</span>
                  </div>

                  <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl">
                    <Smartphone className="w-5 h-5 text-sky-400 mb-2" />
                    <h4 className="font-bold text-xs text-white">Visio & Cours</h4>
                    <p className="text-[10px] text-slate-400 mb-2">Google Meet, Zoom (~0.8 Go/h)</p>
                    <div className="text-2xl font-extrabold text-sky-400">{remainingHours.videoCall} h</div>
                    <span className="text-[10px] text-slate-500">restantes</span>
                  </div>

                  <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl">
                    <Music className="w-5 h-5 text-emerald-400 mb-2" />
                    <h4 className="font-bold text-xs text-white">Musique & Podcasts</h4>
                    <p className="text-[10px] text-slate-400 mb-2">Spotify, Deezer (~0.1 Go/h)</p>
                    <div className="text-2xl font-extrabold text-emerald-400">{remainingHours.music} h</div>
                    <span className="text-[10px] text-slate-500">restantes</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= 7. PARAMÈTRES WI-FI ================= */}
          {activeTab === 'wifi' && (
            <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                <Wifi className="w-4 h-4 text-sky-400" />
                Configuration Wi-Fi Active du Modem M23
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">SSID (Nom Réseau)</span>
                  <span className="font-bold text-white text-sm">{wifiInfo?.ssid || 'M23-4G-Internat'}</span>
                </div>
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Sécurité</span>
                  <span className="font-bold text-white text-sm">{wifiInfo?.security || 'WPA2-PSK'}</span>
                </div>
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Bande de Fréquence</span>
                  <span className="font-bold text-white text-sm">{wifiInfo?.band || '2.4 GHz'}</span>
                </div>
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Canal</span>
                  <span className="font-bold text-white text-sm">{wifiInfo?.channel || '6 (Auto)'}</span>
                </div>
              </div>
              <div className="mt-6 p-4 rounded-xl bg-slate-950/40 border border-slate-800 text-xs text-slate-400 flex items-center gap-3">
                <Lock className="w-5 h-5 text-amber-400 shrink-0" />
                <span>
                  <strong>Garde-fou de sécurité :</strong> La modification du mot de passe Wi-Fi depuis cette interface est verrouillée tant que la commande <code>setwifiinfo</code> n'a pas été formellement validée sur capture réseau.
                </span>
              </div>
            </div>
          )}

          {/* ================= 8. SYSTÈME & MATÉRIEL ================= */}
          {activeTab === 'system' && (
            <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <h3 className="text-sm font-bold mb-4 flex items-center gap-2">
                <Server className="w-4 h-4 text-sky-400" />
                Informations Système & Administration du Modem
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs mb-6">
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Modèle</span>
                  <span className="font-bold text-white">{systemInfo?.hardwareModel || 'M23 LTE Mobile Wi-Fi'}</span>
                </div>
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Version Firmware</span>
                  <span className="font-bold text-white">{systemInfo?.firmwareVersion || 'M23_V2.1.04_PROD'}</span>
                </div>
                <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-400 block font-bold uppercase">Température Processeur</span>
                  <span className="font-bold text-amber-400">{systemInfo?.cpuTemp || '42 °C'}</span>
                </div>
              </div>

              {/* Bouton Reboot Protégé */}
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-rose-300 mb-1">Redémarrage Matériel Sécurisé</h4>
                  <p className="text-[11px] text-slate-400">Envoie la commande <code>rebootcmd</code> au modem M23. Déconnexion temporaire de ~60 secondes.</p>
                </div>
                <button
                  onClick={() => setShowRebootModal(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 flex items-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Redémarrer le modem
                </button>
              </div>
            </div>
          )}

          {/* ================= 9. CONNEXION MODEM & RÉGLAGES ================= */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Carte 1 : Connexion à votre modem M23 */}
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-1 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-sky-400" />
                  Connexion à votre Modem 4G M23
                </h3>
                <p className="text-xs text-slate-400 mb-5">
                  Entrez l'adresse IP locale et les identifiants de votre propre modem pour le gérer en direct.
                </p>

                <form onSubmit={handleSaveModemConfig} className="space-y-4">
                  {/* Sélecteur Mode */}
                  <div>
                    <label className="text-xs font-semibold text-slate-400 block mb-2">Mode de fonctionnement :</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setModemMode('real')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                          modemMode === 'real'
                            ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        Mode Réel (Modem)
                      </button>
                      <button
                        type="button"
                        onClick={() => setModemMode('mock')}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 ${
                          modemMode === 'mock'
                            ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Mode Simulation (Démo)
                      </button>
                    </div>
                  </div>

                  {/* Adresse IP / URL */}
                  <div>
                    <label className="text-xs font-semibold text-slate-400 block mb-1">
                      Adresse IP ou URL du Modem :
                    </label>
                    <input
                      type="text"
                      value={modemIp}
                      onChange={e => setModemIp(e.target.value)}
                      placeholder="Ex: 192.168.100.1 ou http://192.168.1.1"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                      required
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {['192.168.100.1', '192.168.1.1', '192.168.8.1', '192.168.0.1'].map(ipPreset => (
                        <button
                          key={ipPreset}
                          type="button"
                          onClick={() => setModemIp(`http://${ipPreset}`)}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                        >
                          {ipPreset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Chemin API */}
                  <div>
                    <label className="text-xs font-semibold text-slate-400 block mb-1">
                      Chemin API JSON (Firmware M23) :
                    </label>
                    <input
                      type="text"
                      value={modemCmdPath}
                      onChange={e => setModemCmdPath(e.target.value)}
                      placeholder="himiapi/json"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Par défaut <code>himiapi/json</code> pour les modems M23 (laisser vide si racine <code>/</code>).
                    </p>
                  </div>

                  {/* Identifiants Modem */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Utilisateur :</label>
                      <input
                        type="text"
                        value={modemUsername}
                        onChange={e => setModemUsername(e.target.value)}
                        placeholder="admin"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Mot de passe :</label>
                      <div className="relative">
                        <input
                          type={showModemPwd ? 'text' : 'password'}
                          value={modemPassword}
                          onChange={e => setModemPassword(e.target.value)}
                          placeholder={appSettings?.system?.hasModemPassword ? '•••••••• (inchangé si vide)' : 'admin'}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 pr-9 text-xs text-white focus:outline-none focus:border-sky-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowModemPwd(!showModemPwd)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                        >
                          {showModemPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Résultat test connexion */}
                  {modemTestResult && (
                    <div className={`p-3 rounded-xl border text-xs ${
                      modemTestResult.success
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}>
                      <div className="flex items-start gap-2">
                        {modemTestResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                        <span>{modemTestResult.message}</span>
                      </div>
                    </div>
                  )}

                  {/* Boutons Test & Enregistrer */}
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleTestModemConnection}
                      disabled={testingModem}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs transition disabled:opacity-50"
                    >
                      {testingModem ? 'Test en cours...' : 'Tester la connexion'}
                    </button>
                    <button
                      type="submit"
                      disabled={savingModem}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-lg shadow-sky-600/20 transition disabled:opacity-50"
                    >
                      {savingModem ? 'Application...' : 'Enregistrer & Appliquer'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Carte 2 : Personnalisation du Forfait & des Utilisateurs */}
              <div className={`p-6 rounded-2xl border ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                <h3 className="text-sm font-bold mb-1 flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-400" />
                  Forfait Internet & Utilisateurs
                </h3>
                <p className="text-xs text-slate-400 mb-5">
                  Adaptez le volume du forfait mensuel, les seuils d'alerte et les noms des personnes partageant la connexion.
                </p>

                <form onSubmit={handleSavePlanSettings} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Forfait Total (Go) :</label>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        value={planTotalGB}
                        onChange={e => setPlanTotalGB(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Nombre de personnes :</label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={planUserCount}
                        onChange={e => setPlanUserCount(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Budget Quotidien (Go/jour) :</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.1"
                        value={planDailyQuotaGB}
                        onChange={e => setPlanDailyQuotaGB(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-400 block mb-1">Seuil d'Alerte (Go/jour) :</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={planDailyWarningGB}
                        onChange={e => setPlanDailyWarningGB(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-400 block mb-1">
                      Noms des utilisateurs (séparés par des virgules) :
                    </label>
                    <input
                      type="text"
                      value={planUserNames}
                      onChange={e => setPlanUserNames(e.target.value)}
                      placeholder="Ex: Utilisateur 1, Utilisateur 2, Utilisateur 3"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      Votre mot de passe modem reste uniquement dans la mémoire du serveur proxy local et n'est jamais exposé au navigateur.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={savingPlan}
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-600/20 transition disabled:opacity-50"
                  >
                    {savingPlan ? 'Enregistrement...' : 'Sauvegarder le Forfait & Utilisateurs'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODALE REBOOT AVEC DOUBLE CONFIRMATION */}
      {showRebootModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`max-w-md w-full p-6 rounded-2xl border shadow-2xl ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center gap-3 text-rose-400 mb-3">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="font-bold text-sm text-white">Confirmation de Redémarrage</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              Êtes-vous sûr de vouloir redémarrer le modem M23 ? Tous les colocataires connectés perdront temporairement l'accès à Internet.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowRebootModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                Annuler
              </button>
              <button
                onClick={handleReboot}
                disabled={rebooting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 flex items-center gap-2"
              >
                {rebooting ? 'Redémarrage...' : 'Oui, redémarrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
