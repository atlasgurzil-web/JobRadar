# Passation — 2026-12-13 (Antigravity — Statut consultée par défaut)

## Ce qui a été fait

- Ajout de la constante `JOB_STATUS_VIEWED = "consultée"` dans `background.js`.
- Dans `enqueueJobSave()`, chaque nouvelle offre enregistrée dans `linkedin_jobs` reçoit `status: "consultée"`.
- Lors d'une revisite d'une offre existante, son `status` existant (et les autres champs futurs via `...prev`) sont préservés, ou initialisés à `"consultée"` si absents.

## Fichiers modifiés ou créés

- Modifié : `background.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-job-status-viewed.md`

## Vérifications exécutées

- Validation JSON de `manifest.json`, `node --check background.js`, `node --check popup.js`.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`) sur LinkedIn.

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions/` et consulter une offre sur LinkedIn.
2. Passer à l'étape **2.2** : passer l'offre en `incertaine` (avec type `simplifiée` ou `normale`) dès le clic sur le bouton de candidature.
