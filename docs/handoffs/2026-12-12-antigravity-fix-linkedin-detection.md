# Passation — 2026-12-12 (Antigravity — Correction détection LinkedIn)

## Ce qui a été fait

- Correction de 4 causes empêchant la détection LinkedIn dans `manifest.json` et `background.js` :
  1. `host_permissions` élargi de `https://www.linkedin.com/*` à `https://*.linkedin.com/*` (ex. `fr.linkedin.com`).
  2. Regex `extractLinkedInJobId()` étendue aux URLs avec slug (`/jobs/view/<slug>-<id>`) et au paramètre `selectedJobId`.
  3. Correction de `tabs.onUpdated` qui ignorait `status === "complete"` après un `status === "loading"` contenant déjà l'URL (fréquent sur PC lent).
  4. Sélecteurs DOM élargis (`[class*="job-title"]`, `[class*="company-name"]`, `.scaffold-layout__detail`) + repli `document.title`, attente bornée adaptée au PC lent (max 10 × 700 ms), et détection ponctuelle d'un onglet LinkedIn déjà ouvert lors du rechargement (`onInstalled` / `onStartup`).

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `background.js`, `AGENTS.md`, `docs/00-context.md`
- Créé : `docs/handoffs/2026-12-12-antigravity-fix-linkedin-detection.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel sur LinkedIn dans Chrome.

## Prochaines étapes recommandées

1. Cliquer sur **Actualiser (↻)** dans `chrome://extensions/` et vérifier que l'offre LinkedIn s'affiche dans `#linkedin-job-box`.
