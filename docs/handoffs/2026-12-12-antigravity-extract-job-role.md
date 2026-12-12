# Passation — 2026-12-12 (Antigravity — Extraction du rôle et colonne Rôle)

## Ce qui a été fait

- Création de `roles.js` (`extractJobRole`) partagé entre `background.js` (`importScripts("roles.js")`) et `popup.html` (`<script src="roles.js"></script>`), sans duplication de logique.
- Enregistrement automatique du champ `role` lors de chaque détection d'offre LinkedIn dans `background.js` (`enqueueJobSave`).
- Ajout de la colonne `Rôle` (badge `.jobs-db-role`) dans le tableau `Base d'offres LinkedIn` (`popup.html`, `popup.css`, `popup.js`), avec repli `extractJobRole(job.title)` pour les offres déjà enregistrées auparavant.
- Mise à jour de `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Créés : `roles.js`, `docs/handoffs/2026-12-12-antigravity-extract-job-role.md`
- Modifiés : `background.js`, `popup.html`, `popup.css`, `popup.js`, `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check roles.js` (`roles.js OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻) et ouvrir **Base d'offres** pour vérifier la colonne **Rôle** sur les offres existantes et nouvelles.
