# Passation — 2026-12-12 (Antigravity — Bouton rapide Aujourd'hui)

## Ce qui a été fait

- Ajout d'un bouton rapide **Aujourd'hui** (`#today-btn`) dans l'en-tête du calendrier (`popup.html`, `popup.css`, `popup.js`).
- `goToToday()` repositionne le calendrier sur le mois en cours et recentre la ligne sur la carte du jour actuel (`renderCalendar(true)`).
- Mise à jour de `docs/01-architecture.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`, `docs/01-architecture.md`
- Créé : `docs/handoffs/2026-12-12-antigravity-today-button.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions`, changer de mois ou scroller les jours, puis cliquer sur **Aujourd'hui** pour vérifier le retour immédiat à la date du jour.
