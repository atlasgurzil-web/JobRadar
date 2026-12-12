# Passation — 2026-12-11 (Antigravity — Ouverture en nouvel onglet & contrainte PC lent)

## Ce qui a été fait

- Remplacement du menu popup par l'ouverture d'un nouvel onglet au clic sur l'icône de l'extension :
  - Retrait de `default_popup` et ajout de `background.service_worker: "background.js"` dans `manifest.json`.
  - Création de `background.js` (`chrome.action.onClicked` -> `chrome.tabs.create`).
  - Adaptation de `popup.css` pour l'affichage pleine page en onglet (retrait des dimensions fixes popup et des transitions sur les boutons).
- Ajout de la règle **PC lent (performance prioritaire)** dans `AGENTS.md` et mise à jour de `docs/01-architecture.md` et `docs/03-roadmap.md`.

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `popup.css`, `AGENTS.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`
- Créés : `background.js`, `docs/handoffs/2026-12-11-antigravity-open-in-tab.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`).

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions` et cliquer sur son icône pour vérifier l'ouverture d'un nouvel onglet.
