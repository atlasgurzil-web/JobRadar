# Passation — 2026-12-11 (Antigravity — Retrait du suivi dans les cartes de jours)

## Ce qui a été fait

- Retrait complet du suivi « postulé » (texte `day-status`, état `.applied`, stockage `applied_days`) des cartes de jours en haut dans `popup.css` et `popup.js`.
- Le suivi des candidatures et la date relative avec l'heure (`cell_clicks` / `formatRelativeWithTime`) restent uniquement dans chaque cellule plateforme du tableau.
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-11-antigravity-calendar-display-only.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions` et vérifier que les cartes du haut affichent uniquement les jours (sans statut postulé) et que les dates apparaissent uniquement dans les cellules du tableau.
