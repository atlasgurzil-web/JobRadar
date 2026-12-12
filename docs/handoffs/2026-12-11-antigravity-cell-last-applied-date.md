# Passation — 2026-12-11 (Antigravity — Date de postulation par cellule)

## Ce qui a été fait

- Ajout du suivi et de l'affichage de la date de dernière postulation directement dans chaque cellule plateforme du tableau (`popup.css`, `popup.js`) :
  - Ajout de `STORAGE_KEYS.CELL_CLICKS` (`cell_clicks`) indexé par `<skillId>::<platformLabel>` dans `chrome.storage.local`.
  - Au clic sur un `lien`, `recordApplication()` met à jour la cellule concernée et le calendrier, sans re-rendre tout le tableau.
  - Nettoyage automatique des entrées `cellClicks` associées lors de la suppression d'un skill (`deleteSkill`).
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-11-antigravity-cell-last-applied-date.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions`, cliquer sur plusieurs cellules `lien` et vérifier la persistance des dates relatives dans chaque cellule et dans le calendrier.
