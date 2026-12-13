# Passation — 2026-12-13 (Antigravity — Statut incertaine et type de candidature)

## Ce qui a été fait

- Ajout de `enqueueJobApplyClick(jobId, applyType, rawUrl)` dans `background.js`, appelée à la réception du message `APPLY_BUTTON_CLICKED`.
- Dès le clic sur **Easy Apply / Candidature simplifiée** (`simplifiée`) ou **Apply / Postuler** (`normale`), l'offre passe au statut `incertaine` (sans rétrograder une offre déjà marquée `envoyée`) et enregistre `applyType` + `lastApplyClickAt`.
- Ajout de la colonne **Type** (`simplifiée`, `normale` ou `—`) et du style ambre `.jobs-status-badge--uncertain` pour `incertaine` dans **Base d'offres** (`popup.html`, `popup.css`, `popup.js`).

## Fichiers modifiés ou créés

- Modifiés : `background.js`, `popup.html`, `popup.css`, `popup.js`
- Créé : `docs/handoffs/2026-12-13-antigravity-uncertain-apply-status.md`

## Vérifications exécutées

- Validation JSON de `manifest.json`, `node --check background.js`, `node --check popup.js`.
- **Non exécuté** : test manuel dans Chrome (`chrome://extensions`) sur LinkedIn.

## Prochaines étapes / Points d'attention

1. Recharger l'extension dans `chrome://extensions/`, rafraîchir LinkedIn, cliquer sur **Easy Apply / Candidature simplifiée** puis sur **Apply / Postuler**, et vérifier dans **Base d'offres** que le type (`simplifiée` / `normale`) et le statut ambre **`incertaine`** apparaissent.
2. Passer ensuite à l'étape **3.1** : détecter la confirmation d'envoi LinkedIn après une *Candidature simplifiée* et passer le statut à `envoyée`.
