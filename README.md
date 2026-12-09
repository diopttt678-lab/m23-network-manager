# 📡 M23 NETWORK MANAGER — FULL-STACK ENGINEERING

Application locale de gestion, monitoring et contrôle d'un forfait Internet partagé de **100 Go pour 3 personnes** (~3,33 Go/jour) à l'internat via le modem **4G LTE Mobile WiFi M23** (`http://192.168.100.1`).

---

## 📋 1. Architecture Générale

```
m23-network-manager/
├── server/                           # Backend Node.js / Express
│   ├── src/
│   │   ├── services/
│   │   │   ├── m23Service.js         # Intégration du protocole JSON M23 & gestion de session
│   │   │   └── dbService.js          # Persistance locale SQLite (node:sqlite natif)
│   │   ├── routes/                   # Endpoints REST (/api/status, usage, devices, sms, ...)
│   │   ├── middleware/               # Sécurité locale, authentification, gestion d'erreurs
│   │   └── server.js                 # Point d'entrée Express (liaison 127.0.0.1)
│   ├── tests/                        # 16 tests automatisés (Service + Intégration API)
│   │   └── fixtures/                 # Fixtures JSON reproduisant les réponses réelles M23
│   ├── .env.example                  # Modèle de configuration
│   └── package.json
└── client/                           # Frontend React (Vite + Tailwind CSS + Recharts)
    ├── src/
    │   ├── App.jsx                   # Dashboard multi-onglets (Overview, Quotas, Analytics, SMS, Devices...)
    │   ├── index.css
    │   └── main.jsx
    ├── package.json
    └── vite.config.js
```

---

## 🛠️ 2. Protocole M23 (Rétro-Ingénierie & Endpoints)

Le modem M23 communique via des payloads JSON identifiés par `cmdid` :

### Authentification
```json
// Requête envoyée par le serveur :
{
  "cmdid": "login",
  "username": "<MODEM_USERNAME>",
  "password": "<MODEM_PASSWORD>"
}

// Réponse du modem :
{
  "reply": "ok",
  "session": "<SESSION_ID>"
}
```

### Commandes de lecture (requièrent `sessionId`)
- **Vue d'ensemble** : `{"cmdid":"getoverview", "sessionId":"<SESSION_ID>"}`
- **État global et radio** : `{"cmdid":"getallstatus", "sessionId":"<SESSION_ID>"}`
- **Informations système (CPU, Uptime)** : `{"cmdid":"getsysinfo", "sessionId":"<SESSION_ID>"}`
- **Stations connectées** : `{"cmdid":"getconnectedsta", "sessionId":"<SESSION_ID>"}`
- **Paramètres Wi-Fi** : `{"cmdid":"getwifiinfo", "sessionId":"<SESSION_ID>"}`

### Redémarrage matériel
```json
{
  "cmdid": "rebootcmd",
  "sessionId": "<SESSION_ID>",
  "params": "reboot"
}
```

---

## ⚙️ 3. Configuration (`.env`)

Dans le dossier `server/`, copiez `.env.example` en `.env` :

```env
PORT=5000
HOST=127.0.0.1
MODE=mock

# Adresse du modem
MODEM_BASE_URL=http://192.168.100.1

# IMPORTANT : Chemin HTTP des requêtes JSON sur le modem M23
# Sur firmware HMIFI/Himi : "himiapi/json"
# Laissez vide "" si les requêtes POST sont envoyées directement sur la racine "/"
MODEM_CMD_PATH=himiapi/json

# Identifiants du modem (à renseigner uniquement dans votre fichier local .env)
MODEM_USERNAME=admin
MODEM_PASSWORD=

# Sécurité applicative locale
APP_PASSWORD=
SESSION_SECRET=change_this_session_secret

# Forfait et Quotas (Internat - 3 personnes)
TOTAL_QUOTA_GB=100
USER_COUNT=3
DAILY_QUOTA_GB=3.33
DAILY_WARNING_GB=3

# Garde-fous de sécurité matérielle (désactivés par défaut)
ENABLE_REAL_REBOOT=false
ENABLE_REAL_SMS=false
ENABLE_REAL_MAC_CONTROL=false
```

---

## 🚦 4. Configuration rapide depuis l'Interface Web (Multi-Utilisateurs)

Aucune modification manuelle de fichier n'est obligatoire pour utiliser l'application avec votre propre modem M23 :

1. Connectez votre ordinateur au réseau Wi-Fi de votre modem M23.
2. Lancez le serveur backend et l'interface React, puis ouvrez **`http://127.0.0.1:3000`**.
3. Allez dans l'onglet **« Connexion & Réglages »** (ou cliquez sur le badge IP en haut à droite).
4. Saisissez l'**adresse IP** de votre modem (ex: `192.168.100.1`, `192.168.1.1`, `192.168.8.1`), votre utilisateur/mot de passe, puis cliquez sur **« Tester la connexion »** et **« Enregistrer & Appliquer »**.
5. Personnalisez dans la même page votre forfait total (ex: `100 Go`), le nombre d'utilisateurs et leurs prénoms.

### Basculement MODE MOCK ⇄ MODE REAL

1. **MODE MOCK (`MODE=mock`)** :
   - Fonctionne sans être connecté au modem M23 (idéal pour découvrir ou tester).
   - Fournit des métriques 4G simulées, un historique 30 jours dans SQLite et des appareils de démonstration.
2. **MODE REAL (`MODE=real`)** :
   - Échange en direct avec l'IP configurée de votre modem M23.
   - **Résilience hors-ligne (Stale Cache)** : Si le modem s'éteint ou redémarre, le serveur ne plante jamais. Il sert les dernières données connues avec leur date d'observation (`lastSeen`), en signalant clairement que les données sont anciennes.
   - **Sécurité** : Aucun IMEI, mot de passe Wi-Fi ou mot de passe administrateur n'est transmis à l'interface React.

---

## 💻 5. Installation & Exécution

> **Prérequis** : Node.js **22+** (requis pour le module natif `node:sqlite`).

### Installation rapide depuis la racine du dépôt
```bash
git clone https://github.com/diopttt678-lab/m23-network-manager.git
cd m23-network-manager
npm run install:all
cp server/.env.example server/.env
```

### Étape 1 : Démarrer le Backend Express & SQLite
```bash
cd server
npm start
```
*Le backend démarre sur `http://127.0.0.1:5000`.*

### Étape 2 : Lancer la suite de tests automatisés
```bash
cd server
npm test
```
*Résultat : 20 tests unitaires et d'intégration validés à 100%.*

### Étape 3 : Démarrer le Frontend React (Vite)
```bash
cd client
npm run dev
```
*L'application est accessible sur `http://127.0.0.1:3000`.*

---

## 📊 6. Fonctionnalités de l'Interface Utilisateur (React)

1. **Overview** : Connexion modem, signal 4G (dBm et 5 barres), opérateur, batterie animée, Uptime, température CPU, adresse IP WAN avec bouton de masquage (confidentialité).
2. **Data Management** :
   - Jauge 1 : Total forfait (100 Go, jours restants).
   - Jauge 2 : Quota journalier (3,33 Go) avec alerte visuelle au-delà de 3 Go.
   - Jauge 3 : Solde restant et projection.
   - Attribution manuelle aux 3 colocataires (*Alex, Mehdi, Maxime*).
3. **Analytics (Recharts)** : Graphique d'aire interactif sur 30 jours avec ligne repère du quota quotidien (3,33 Go), moyenne et pic journalier.
4. **Appareils Connectés** : Recherche et filtrage (Tous, En ligne, Bloqués), tableau complet avec bouton *Bloquer / Débloquer MAC*.
5. **Gestionnaire SMS 4G** : Boîte de réception SIM avec décodage des alertes opérateur, envoi de SMS avec raccourcis rapides (`SOLDE` au 555, `CONSO` au 888).
6. **Simulateur d'Usage** : Estimation des heures restantes en Streaming HD, SD, Visio et Musique selon le quota disponible du jour + recommandations Mode Éco.
7. **Administration & Redémarrage Sécurisé** : Double confirmation obligatoire avant d'envoyer la commande `rebootcmd`.
8. **Thème Sombre / Clair** : Basculement en un clic.
