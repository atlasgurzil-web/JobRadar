# Passation — 2026-12-19 (Antigravity — Découpage en modules ES vanilla)

## Ce qui a été fait

- Création de la branche `refactor/split-js-modules` depuis `main` (`e8ea7db`).
- Découpage sans bundler ni changement fonctionnel de `background.js` (1100 → 262 lignes) et `popup.js` (1743 → 344 lignes) en 12 modules ES vanilla :
  - Partagé : `shared/jobs.js` (11 lignes)
  - Service worker : `background/url.js` (56 l.), `background/jobs-storage.js` (283 l.), `background/page-extractors.js` (201 l.), `background/apply-listener.js` (313 l.)
  - Interface : `popup/constants.js` (78 l.), `popup/dates.js` (81 l.), `popup/dom.js` (50 l.), `popup/skills-backup.js` (204 l.), `popup/calendar.js` (132 l.), `popup/jobs-db.js` (485 l.), `popup/skills.js` (504 l.)
- Activation du chargement ES module natif dans `manifest.json` (`"type": "module"` sous `background`, permissions inchangées) et `popup.html` (`<script type="module" src="popup.js"></script>`).
- Conservation stricte de la compatibilité MV3 : enregistrement synchrone au top-level des 7 listeners Chrome dans `background.js` et fonctions `extractJobFromLinkedInPage` / `attachEasyApplyClickListener` 100 % autonomes (zéro import).
- Mise à jour de `docs/01-architecture.md`, ajout de l'ADR `docs/decisions/0005-split-js-es-modules.md` et indexation dans `docs/decisions/README.md`.

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `popup.html`, `background.js`, `popup.js`, `docs/01-architecture.md`, `docs/decisions/README.md`
- Créés : `shared/jobs.js`, `background/url.js`, `background/jobs-storage.js`, `background/page-extractors.js`, `background/apply-listener.js`, `popup/constants.js`, `popup/dates.js`, `popup/dom.js`, `popup/skills-backup.js`, `popup/calendar.js`, `popup/jobs-db.js`, `popup/skills.js`, `docs/decisions/0005-split-js-es-modules.md`, `docs/handoffs/2026-12-19-antigravity-split-js-modules.md`

## Vérifications exécutées

- `manifest.json` : JSON valide, `background: { service_worker: 'background.js', type: 'module' }`, permissions inchangées (`storage`, `tabs`, `scripting`, `https://*.linkedin.com/*`).
- `node --check` sur les **14 fichiers `.js`** : OK (`ALL_14_NODE_CHECK_OK`).
- Vérification statique du graphe d'imports/exports : 0 cycle, tous les exports nommés correspondent, extensions `.js` explicites, 22 IDs HTML = 22 `getElementById`, 0 clé `elements.*` manquante, modules injectés sans import (`IMPORT_EXPORT_DAG_OK`, `DOM_BINDINGS_OK`, `INJECTED_MODULES_STANDALONE_OK`).
- Smoke tests runtime Node ESM (`node --input-type=module`) : import de `background.js` (7 listeners Chrome enregistrés synchronement), `background/url.js`, `background/jobs-storage.js` (save → documents CV/LM → clic `incertaine` → confirm `envoyée` avec préservation des labels), `shared/jobs.js`, `popup/dates.js`, `popup/dom.js`, `popup/skills-backup.js`, et import propre de `popup/{constants,calendar,jobs-db,skills}.js` : OK (`ESM_RUNTIME_SMOKE_TESTS_OK`).
- **Non exécuté** : test navigateur réel dans Chrome (`chrome://extensions`).

## Prochaines étapes / Points d'attention

- Recharger l'extension dans `chrome://extensions` (indispensable après ajout de `"type": "module"` dans `manifest.json`) et vérifier : ouverture onglet, détection LinkedIn + clic/confirmation, `Base d'offres` (filtres, pagination, labels CV/LM), CRUD skills, calendrier et export/import JSON.
- Une fois testé, commiter `refactor/split-js-modules`, puis fusionner dans `main` et pousser sur GitHub si tout est bon.
