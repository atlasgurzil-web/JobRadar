# Passation — 2026-12-12 (Antigravity — Bouton Base d'offres à la place de l'encadré en haut)

## Ce qui a été fait

- Suppression de l'encadré `#linkedin-job-box` au-dessus des skills dans `popup.html`, `popup.css` et `popup.js` pour garder l'écran principal propre.
- Ajout d'un bouton `Base d'offres (N)` (`#open-jobs-db-btn`) dans l'en-tête permettant d'ouvrir une vue tableau dédiée (`#jobs-db-view`) listant les offres enregistrées dans `chrome.storage.local` (`linkedin_jobs` : Offre, Entreprise, 1ʳᵉ vue, Dernière vue, Visites, Lien), avec bouton `← Retour`.
- Rendu paresseux : le tableau de la base d'offres n'est généré que lorsque l'utilisateur ouvre cette vue (impact nul sur le PC au repos).
- Mise à jour de `docs/00-context.md`, `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `popup.html`, `popup.css`, `popup.js`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-12-antigravity-jobs-database-button.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻) et cliquer sur **Base d'offres** pour vérifier le tableau et le retour vers **Mes Skills**.
