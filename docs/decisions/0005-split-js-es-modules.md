# 0005 — Découpage de `background.js` et `popup.js` en modules ES vanilla

- **Date** : 2026-12-19
- **Auteur** : Antigravity
- **Statut** : Acceptée

## Contexte

Après la fusion de `fix/chrome-live-checks`, `feat/jobs-db-filters`, `feat/skills-json-backup` et `feat/application-documents` dans `main`, `background.js` atteignait 1100 lignes et `popup.js` 1743 lignes (bien au-delà du seuil indicatif de ~500 lignes de `docs/02-conventions.md`). Deux fichiers monolithiques augmentent les risques de conflits Git multi-agents et compliquent la lecture ainsi que l'isolation des fonctions injectées via `chrome.scripting.executeScript`.

## Décision

Découper le code en **12 modules ES natifs** (sans bundler, sans étape de build et sans dépendance externe), en conservant `background.js` et `popup.js` comme points d'entrée :

- `shared/jobs.js` : constantes `linkedin_jobs`, statuts et `normalizeDocumentLabel()` (supprime la duplication entre service worker et UI).
- `background/{url,jobs-storage,page-extractors,apply-listener}.js` : séparation stricte entre utilitaires URL, file séquentielle de stockage (`storageQueue`) et fonctions injectées (`extractJobFromLinkedInPage`, `attachEasyApplyClickListener`), qui restent **100 % autonomes** (aucun import externe) pour rester sérialisables par `chrome.scripting.executeScript({ func })`.
- `popup/{constants,dates,dom,skills-backup,calendar,jobs-db,skills}.js` : contrôleurs légers recevant `state`, `elements` et des callbacks explicites afin de garantir un graphe d'imports **strictement acyclique**.
- Chargement natif : `"type": "module"` ajouté dans `manifest.json` (`background`) et `<script type="module" src="popup.js"></script>` dans `popup.html`, avec enregistrement **synchrone au niveau racine** de tous les listeners Chrome dans `background.js` (exigence MV3).

## Conséquences

- **Positif** : fichiers courts et cohérents (11 à 504 lignes), zéro dépendance, zéro surcoût de build, moins de conflits Git et isolation claire des fonctions injectées dans LinkedIn.
- **Limites / compromis** : nécessite Chrome récent compatible service worker ES module (Chrome 91+) et un rechargement manuel dans `chrome://extensions` après ajout de `"type": "module"` dans `manifest.json`.
- **Performance (PC lent)** : uniquement 12 petits fichiers locaux chargés une seule fois au démarrage, aucun import dynamique, aucun script permanent ajouté.
