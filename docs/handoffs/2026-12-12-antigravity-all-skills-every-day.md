# Passation — 2026-12-12 (Antigravity — Affichage complet des skills sur tous les jours)

## Ce qui a été fait

- Suppression du bouton **Tout afficher** (`#calendar-filter-bar` / `#clear-day-filter-btn`) dans `popup.html`, `popup.css` et `popup.js`.
- Sélection d'aujourd'hui par défaut (`selectedDayKey = toDateKey(initialDate)`).
- Tous les skills et tous les `lien` restent affichés dans le tableau quel que soit le jour sélectionné dans le calendrier (`selectDay()` / `render()` / `createPlatformCell()`).
- `goToToday()` revient au mois en cours, resélectionne aujourd'hui, centre la carte du jour et met à jour le tableau.
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-12-antigravity-all-skills-every-day.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions` et vérifier que chaque jour affiche bien tous les skills et tous les liens, et que **Aujourd'hui** revient bien sur aujourd'hui.
