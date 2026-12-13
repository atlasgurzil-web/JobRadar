# Passation — 2026-12-13 (Antigravity — Détection clic Easy Apply)

## Ce qui a été fait

- Ajout dans `background.js` de l'injection ciblée de `attachEasyApplyClickListener()` sur les pages `https://*.linkedin.com/jobs/*` via `chrome.scripting.executeScript` (`ensureEasyApplyListener()`), sans script permanent hors LinkedIn Jobs.
- Écouteur `click` ajouté sur `document` en phase capture (`true`), avec garde anti-doublon (`window.__skillsManagerEasyApplyListenerAttached`).
- Récupération de l'élément cliqué via `event.target.closest('button, a, [role="button"]')`.
- Identification insensible à la casse via `aria-label` ou texte visible (`Easy Apply`), avec filtrage des faux positifs provenant des filtres de recherche LinkedIn (`aria-pressed`, `aria-checked`, classes/conteneurs de filtres, libellés contenant `filter`/`filtre`).
- Envoi d'un message `EASY_APPLY_CLICKED` vers `background.js` via `chrome.runtime.sendMessage`, log de confirmation dans la console de la page et réception dans `chrome.runtime.onMessage` côté `background.js`.

## Fichiers modifiés ou créés

- Modifié : `background.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-easy-apply-click.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` et vérification syntaxique `node --check background.js` et `node --check popup.js` (à confirmer selon sortie de commande).
- **Non exécuté** : test manuel en direct sur une page LinkedIn dans Chrome (`chrome://extensions`).

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions`.
2. Ouvrir une offre LinkedIn avec un bouton **Easy Apply**, cliquer dessus et vérifier la confirmation dans la console de la page ainsi que dans la console du service worker `background.js`.
3. Tester un clic sur le filtre de recherche **Easy Apply** dans LinkedIn Jobs pour vérifier qu'aucun faux positif n'est déclenché.
