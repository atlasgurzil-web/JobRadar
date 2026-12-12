# 0004 — Allègement stockage et UI sans modifier la logique de détection

- **Date** : 2026-12-12
- **Auteur** : Antigravity
- **Statut** : Acceptée

## Contexte

Le passage à `webNavigation` et le durcissement des délais dans `extractJobFromLinkedInPage` (testés sur une branche séparée `perf/optimize-browser-performance`) ont réduit la fiabilité de collecte des offres LinkedIn sur PC lent. L'utilisateur a choisi de repartir proprement de `main` pour conserver intacte la logique de détection éprouvée (`chrome.tabs.onUpdated`, `chrome.tabs.onActivated`, 8 × 350 ms et sélecteurs existants), tout en appliquant uniquement les gains sans risque.

## Décision

1. Conserver `manifest.json` et toute la logique de déclenchement et d'extraction DOM de `background.js` identiques à `main`.
2. Dans `enqueueJobSave()` (`background.js`), normaliser l'URL stockée via `buildCanonicalJobUrl()` (`https://www.linkedin.com/jobs/view/<jobId>/`), supprimer l'écriture inutilisée `last_linkedin_job` et éviter les réécritures redondantes à moins de 60 s si l'offre est déjà en tête de liste.
3. Dans `popup.html`, `popup.css` et `popup.js`, paginer la `Base d'offres` par tranches de 50 lignes (`#load-more-jobs-btn`), purger `day_clicks` au-delà de 180 jours, déléguer les écouteurs d'événements et mettre à jour en place les lignes/cellules concernées (`syncCalendarSelection`, `updateAllPlatformDates`, `updateSkillRows`).

## Conséquences

- **Positif** : fiabilité de détection de `main` entièrement préservée, empreinte JSON et coût DOM fortement réduits sur PC lent, aucune nouvelle permission Chrome requise.
- **Limites** : le service worker reste éveillé par `chrome.tabs.onUpdated` / `onActivated` (compromis assumé pour ne rater aucune offre ni aucun onglet ouvert en arrière-plan).
