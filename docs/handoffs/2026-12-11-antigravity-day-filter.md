# Passation — 2026-12-11 (Antigravity — Filtre par jour au clic sur le calendrier)

## Ce qui a été fait

- Transformation des cartes de jours du calendrier en boutons cliquables (`popup.html`, `popup.css`, `popup.js`).
- Ajout de l'historique par jour `day_clicks` (`STORAGE_KEYS.DAY_CLICKS`) dans `chrome.storage.local` pour conserver les clics de chaque journée même si la même cellule est re-cliquée un autre jour.
- Cliquer sur un jour (`toggleDayFilter`) filtre le tableau pour n'afficher que les skills et les `lien` cliqués ce jour-là ; re-cliquer ou cliquer sur **Tout afficher** (`clearDayFilter`) réaffiche tout le tableau.
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-11-antigravity-day-filter.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions`, cliquer sur des `lien` et cliquer sur les jours du calendrier pour vérifier le filtrage.
