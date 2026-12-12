# Passation — 2026-12-11 (Antigravity — Ligne calendrier de candidatures)

## Ce qui a été fait

- Ajout d'une ligne de cartes calendrier au-dessus du tableau dans `popup.html`, `popup.css` et `popup.js` :
  - Affichage de tous les jours du mois affiché sur une ligne horizontale avec navigation `<` / `>`.
  - Marquage automatique du jour courant dans `chrome.storage.local` (`applied_days`) au clic sur un `lien` du tableau (`recordTodayApplication`).
  - Affichage dans chaque case marquée de la date relative avec l'heure (`Auj. HH:MM`, `Hier HH:MM`, `Il y a Xj HH:MM`, sans timer en arrière-plan pour préserver les performances).
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-11-antigravity-calendar-strip.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions`, cliquer sur un `lien` et vérifier la mise à jour de la carte du jour dans le calendrier.
