# Passation — 2026-12-11 (Antigravity — Suppression du remplissage)

## Ce qui a été fait

- Suppression de la fonctionnalité « Remplir le champ » et de toutes ses dépendances :
  - Retrait des permissions `activeTab` et `scripting` dans `manifest.json` (seule `storage` reste), passage en v1.1.0 (`Skills Manager`).
  - Retrait de `#fill-btn` et de l'option `tags` dans `popup.html`, renommage en `copy-format` / `.copy-options` / `.btn-copy` dans `popup.html` et `popup.css`.
  - Suppression de `fillOnActivePage()` et `injectSkillsIntoPage()` dans `popup.js` ; remplacement de `FILL_MODE` (`fill_mode`) par `COPY_FORMAT` (`copy_format`).
- Mise à jour de la documentation (`README.md`, `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`) et ajout de `docs/decisions/0002-remove-page-autofill.md`.

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `popup.html`, `popup.css`, `popup.js`, `README.md`, `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`, `docs/decisions/README.md`
- Créés : `docs/decisions/0002-remove-page-autofill.md`, `docs/handoffs/2026-12-11-antigravity-remove-autofill.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`) et contrôle syntaxique `node --check popup.js` (`popup.js OK`), exécutés avec succès après la dernière modification.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions` et vérifier ajout, modification, suppression, filtre et copie.
