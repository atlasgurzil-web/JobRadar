# Passation — 2026-12-12 (Antigravity — Optimisation performances navigateur & Git)

## Ce qui a été fait

- Initialisation du dépôt Git local sur `main`, liaison avec `origin` (`https://github.com/atlasgurzil-web/JobRadar.git`), commit de référence et création de la branche `perf/optimize-browser-performance`.
- Remplacement de `chrome.tabs.onUpdated` / `chrome.tabs.onActivated` globaux par `chrome.webNavigation.onCompleted` et `chrome.webNavigation.onHistoryStateUpdated` filtrés sur `linkedin.com/jobs` et `*.linkedin.com/jobs` (`frameId === 0`).
- Optimisation de `extractJobFromLinkedInPage` dans `background.js` : ciblage sur le conteneur détail/top-card, priorité aux sélecteurs directs, backoff `[300, 500, 800, 1100]` ms et repli `[class*="..."]` exécuté une seule fois à la fin si nécessaire.
- Allègement de `chrome.storage.local` : normalisation vers `https://www.linkedin.com/jobs/view/<jobId>/`, suppression de `last_linkedin_job` (non lu), délai anti-réécriture de 60 s si l'offre est déjà en tête, et purge de `day_clicks` au-delà de 180 jours dans `popup.js`.
- Optimisation UI dans `popup.html`, `popup.css`, `popup.js` : pagination par tranches de 50 offres dans `Base d'offres` (`#load-more-jobs-btn`), délégation d'événements sur le calendrier et le tableau des skills, et mises à jour DOM ciblées (`syncCalendarSelection`, `updateAllPlatformDates`, `updateSkillRows`).
- Mise à jour documentaire (`AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`, `docs/decisions/0004-webnavigation-filter-and-lightweight-ui.md`, `docs/decisions/README.md`).

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`, `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`, `docs/decisions/README.md`
- Créés : `docs/decisions/0004-webnavigation-filter-and-lightweight-ui.md`, `docs/handoffs/2026-12-12-antigravity-perf-webnavigation-ui.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` et vérification syntaxique `node --check background.js` / `node --check popup.js`.
- **Non exécuté** : test manuel en direct dans Chrome (`chrome://extensions/` et navigation LinkedIn Jobs).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻) pour prendre en compte la permission `webNavigation`.
2. Vérifier la détection d'offres sur LinkedIn Jobs (navigation liste + ouverture directe) et tester la vue `Base d'offres` (dont le bouton `Afficher plus` si > 50 offres).
3. Fusionner `perf/optimize-browser-performance` dans `main` une fois validé dans Chrome.
