# Passation — 2026-12-13 (Antigravity — Colonne Statut dans Base d'offres)

## Ce qui a été fait

- Ajout d'une colonne **Statut** dans le tableau **Base d'offres LinkedIn** (`popup.html`, `popup.css`, `popup.js`).
- Chaque ligne affiche un badge `.jobs-status-badge` avec `job.status || "consultée"`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-jobs-status-column.md`

## Vérifications exécutées

- Validation JSON de `manifest.json`, `node --check background.js`, `node --check popup.js`.
- **Non exécuté** : test visuel dans Chrome (`chrome://extensions`).

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions/` et ouvrir **Base d'offres (N)** pour vérifier l'affichage de la colonne **Statut** (`consultée`).
2. Passer ensuite à l'étape **2.2** (passer l'offre en `incertaine` avec le type `simplifiée` ou `normale` dès le clic sur le bouton de candidature).
