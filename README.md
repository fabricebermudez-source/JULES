# AudioSync Studio - Alternative PluralEyes & Template HTML

**AudioSync Studio** est une application web et un template HTML5 moderne conçu comme une alternative gratuite et open-source à **PluralEyes** (outil de synchronisation audio/vidéo multi-caméras récemment abandonné par Maxon).

L'application permet d'importer plusieurs pistes audio ou fichiers vidéo (caméras multiples, enregistreur audio externe, micro-cravate), d'analyser les formes d'ondes audio par intercorrélation (Cross-Correlation via l'API Web Audio), et d'exporter une séquence synchronisée au format **XML (Premiere Pro / Final Cut Pro)** ou **EDL (DaVinci Resolve)**.

---

## 🌟 Fonctionnalités Principales

- **Modèle HTML/CSS/JS Responsif & Dark Theme** : Interface utilisateur sombre élégante inspirée des logiciels de montage vidéo professionnels (Premiere Pro, DaVinci Resolve).
- **Synchronisation Audio Automatique (Auto-Sync)** : Calcul précis du décalage (offset en secondes et en images/frames) par intercorrélation des signaux audio.
- **Visualisation des Formes d'Ondes (Waveforms)** : Rendu fluide sur canvas HTML5 des formes d'ondes pour chaque piste audio/vidéo.
- **Support des Taux d'Images (FPS)** : Sélection configurable (24 fps, 25 fps PAL, 29.97 NTSC, 30 fps, 60 fps).
- **Exportation NLE Multi-Formats** :
  - **FCPXML / Premiere XML (`.xml`)** pour Adobe Premiere Pro, Final Cut Pro et DaVinci Resolve.
  - **EDL (`.edl`)** pour Edit Decision List standard.
- **Mode Démo Intégré** : Permet de tester l'outil immédiatement sans télécharger de fichiers volumineux.

---

## 📂 Structure du Projet

```text
├── index.html        # Template Web HTML5 principal
├── styles.css        # Feuille de style CSS sur thème sombre (NLE design)
├── sync-core.js      # Moteur d'intercorrélation audio & générateur XML/EDL
├── app.js            # Contrôleur d'interface Web & Web Audio API
├── test/
│   └── sync.test.js  # Tests unitaires automatisés Node.js
└── README.md         # Documentation
```

---

## 🚀 Utilisation

### 1. Lancer l'Application Web
Ouvrez simplement le fichier `index.html` dans n'importe quel navigateur web moderne (Google Chrome, Firefox, Edge, Safari) :
```bash
open index.html
# Ou avec un serveur local HTTP :
npx serve .
```

### 2. Procédure de Synchronisation
1. **Glissez-déposez** vos fichiers audio (WAV, MP3, AAC) ou vidéo (MP4, MOV).
2. La première piste chargée est définie comme **Piste de Référence** (ex: enregistrement micro master). Vous pouvez changer la piste de référence à tout moment.
3. Cliquez sur **⚡ Synchroniser les Pistes (Auto-Sync)** pour calculer automatiquement les décalages d'alignement.
4. Sélectionnez le nombre d'images par seconde (FPS) souhaité.
5. Cliquez sur **🎬 Exporter XML** ou **📄 Exporter EDL** pour télécharger le fichier de séquence à importer dans votre logiciel de montage.

---

## 🧪 Exécution des Tests Unitaires

Le moteur de calcul `sync-core.js` contient une suite de tests unitaires exécutables via Node.js :

```bash
node test/sync.test.js
```

---

## 📜 Licence

Projet open-source distribué sous licence MIT. Libre d'utilisation pour vos projets personnels ou commerciaux.
