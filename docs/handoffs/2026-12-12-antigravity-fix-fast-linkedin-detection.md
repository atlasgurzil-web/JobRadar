# Passation — 2026-12-12 (Antigravity — Correction des offres manquées lors du parcours rapide)

## Ce qui a été fait

- Identification et correction des 3 causes faisant manquer des offres dans `background.js` :
  1. Retrait de `.scaffold-layout__detail a[href*="/jobs/view/"]` de `getRenderedDetailJobId()` (pouvait lire un lien d'offre similaire en bas du panneau et bloquer la détection 6 secondes jusqu'au `{ stale: true }`).
  2. Réduction du blocage lorsque l'entreprise tarde : dès que le titre est disponible après 2 tentatives (ou immédiatement via la carte `[data-job-id]` / `[data-occludable-job-id]`), l'offre est enregistrée sans attendre 6 secondes.
  3. Lecture directe de la carte d'offre dans la liste gauche (`readFromJobCard`) dès 250 ms, avant même la fin du chargement du panneau droit.

## Fichiers modifiés ou créés

- Modifié : `background.js`
- Créé : `docs/handoffs/2026-12-12-antigravity-fix-fast-linkedin-detection.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test en direct sur LinkedIn dans Chrome.

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/` (↻) et parcourir ~10 offres rapidement sur LinkedIn pour vérifier qu'elles sont toutes enregistrées.
