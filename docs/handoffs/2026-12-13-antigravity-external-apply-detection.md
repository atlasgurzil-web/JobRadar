# Passation — 2026-12-13 (Antigravity — Détection Apply / Postuler externe)

## Ce qui a été fait

- Refactorisation de la détection dans `attachEasyApplyClickListener()` (`background.js`) via `detectApplyType()` qui distingue :
  - `easy_apply` : **Easy Apply** / **Candidature simplifiée**
  - `external_apply` : **Apply** / **Postuler**
- Renforcement de l'anti-faux positifs pour les menus/popovers de filtres LinkedIn (`.search-reusables__filter-value-container`, `.reusable-search-filters-trigger-dropdown__container`, `.jobs-search-advanced-filters`).
- Mise à jour du bandeau discret (`showApplyBanner()`) : bordure verte pour `Candidature simplifiée détectée` et bordure bleue pour `Candidature externe détectée`.
- Envoi et réception du message unifié `APPLY_BUTTON_CLICKED` avec `applyType`.

## Fichiers modifiés ou créés

- Modifié : `background.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-external-apply-detection.md`

## Vérifications exécutées

- Validation JSON de `manifest.json`, `node --check background.js`, `node --check popup.js`.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`) sur LinkedIn.

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions`, rafraîchir LinkedIn, et tester un clic sur **Apply / Postuler** (bandeau bleu `Candidature externe détectée`) ainsi que sur **Easy Apply / Candidature simplifiée** (bandeau vert).
2. Passer ensuite à l'étape **2.1** (statut `consultée` par défaut dans `linkedin_jobs`).
