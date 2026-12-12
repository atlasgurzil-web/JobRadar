# Passation — 2026-12-12 (Antigravity — Correction du bouton Aujourd'hui)

## Ce qui a été fait

- Correction du retour à aujourd'hui dans `popup.css` et `popup.js` :
  - Ajout de `position: relative` sur `.calendar-days` et remplacement de `scrollIntoView()` par un calcul explicite de `container.scrollLeft` dans `requestAnimationFrame` pour centrer la carte du jour actuel de façon fiable.
  - Dans `goToToday()`, réinitialisation d'un éventuel filtre actif (`selectedDayKey = null` + `render()`) avant d'afficher le mois en cours et de centrer aujourd'hui.

## Fichiers modifiés ou créés

- Modifiés : `popup.css`, `popup.js`
- Créé : `docs/handoffs/2026-12-12-antigravity-fix-today-button.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Cliquer sur le bouton de rechargement (↻) de l'extension dans `chrome://extensions`, rouvrir l'onglet de l'extension et tester **Aujourd'hui**.
