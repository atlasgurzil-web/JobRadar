# Passation — 2026-12-12 (Antigravity — Correction extraction du rôle)

## Ce qui a été fait

- Amélioration de `extractJobRole()` dans `roles.js` :
  - Prise en charge de `front` / `back` seuls (ex. `Ingénieur Front`), des tirets Unicode (`\u2010-\u2015`), des variantes collées (`ReactJS`, `VueJS`, `NextJS`, `NodeJS`), de `JavaScript`/`JS`/`TS`, `.NET`/`C#` et des titres `Développeur Web` / `Engineer`.
- Dans `popup.js` (`renderJobsDbTable`), recalcul direct via `extractJobRole(job.title)` pour que les offres déjà en base affichent immédiatement le rôle corrigé.

## Fichiers modifiés ou créés

- Modifiés : `roles.js`, `popup.js`
- Créé : `docs/handoffs/2026-12-12-antigravity-fix-role-extraction.md`

## Vérifications exécutées

- Tests Node sur `extractJobRole` + validation `manifest.json`, `roles.js`, `background.js`, `popup.js`.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻) et ouvrir **Base d'offres** pour vérifier la colonne **Rôle**.
