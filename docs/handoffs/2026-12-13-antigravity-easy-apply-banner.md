# Passation — 2026-12-13 (Antigravity — Bandeau discret Easy Apply)

## Ce qui a été fait

- Prise en charge de **Candidature simplifiée** en plus de **Easy Apply** dans `isEasyApplyButton()` (`background.js`).
- Ajout de `showEasyApplyBanner()` dans `attachEasyApplyClickListener()` (`background.js`) : affiche un bandeau discret fixe en bas à droite (`Skills Manager : Candidature simplifiée détectée`) pendant 3 secondes, sans animation et avec `pointer-events: none`.

## Fichiers modifiés ou créés

- Modifié : `background.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-easy-apply-banner.md`

## Vérifications exécutées

- Validation JSON de `manifest.json`, `node --check background.js`, `node --check popup.js`.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`) sur LinkedIn.

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions`, rafraîchir LinkedIn, et cliquer sur **Easy Apply** ou **Candidature simplifiée** pour vérifier l'apparition du bandeau pendant 3 secondes.
2. Passer ensuite à l'étape **1.3** (détection du bouton *Apply / Postuler* externe) si validé.
