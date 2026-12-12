# Passation — 2026-12-12 (Antigravity — Répertoire complet des offres LinkedIn & détection fiabilisée)

## Ce qui a été fait

- Fiabilisation de la détection LinkedIn dans `background.js` :
  - Suppression du blocage sur `tab.status === "loading"` lors d'une navigation SPA (`history.pushState`) ; distinction entre `inFlightJobByTab` et `completedJobByTab` pour ne pas rater la fin de chargement.
  - Ajout d'une vérification `getRenderedDetailJobId()` dans `extractJobFromLinkedInPage(expectedJobId)` pour éviter de lire l'ancienne offre avant que le volet droit soit mis à jour, et arrêt rapide si l'URL a déjà changé vers une autre offre.
  - Extension des sélecteurs DOM (vues authentifiée et publique `top-card` / `topcard`) et écoute de `chrome.tabs.onActivated`.
  - File d'écriture sérialisée `enqueueJobSave()` pour ne perdre aucune offre lors de clics rapides.
- Enregistrement et affichage de **toutes** les offres détectées (`linkedin_jobs`, dédupliquées par `jobId`, max 500) dans `popup.html`, `popup.css`, `popup.js` (`renderLinkedInJobsList`), avec badge **Nouvelle offre** ou **Déjà consultée (X×)** dans `renderLinkedInJob`.
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `background.js`, `popup.html`, `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-12-antigravity-linkedin-jobs-history.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test en direct sur plusieurs offres LinkedIn dans Chrome.

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻), parcourir plusieurs offres sur LinkedIn (et revenir sur une offre déjà vue) pour vérifier le répertoire et le badge `Déjà consultée`.
