# Passation — 2026-12-12 (Antigravity — Détection minimale des offres LinkedIn)

## Ce qui a été fait

- Implémentation du scénario 2 minimal dans `manifest.json` et `background.js` :
  - Ajout des permissions `tabs`, `scripting` et `host_permissions` (`https://www.linkedin.com/*`) dans `manifest.json`.
  - Écoute légère de `chrome.tabs.onUpdated` (et nettoyage sur `chrome.tabs.onRemoved`) dans `background.js` pour détecter les changements d'offre LinkedIn (`currentJobId` ou `/jobs/view/<id>`).
  - Lecture ponctuelle du DOM (`extractJobFromLinkedInPage`) via `chrome.scripting.executeScript` avec attente bornée (sans `MutationObserver` ni surveillance permanente) pour récupérer `title`, `company` et `url`.
  - Enregistrement de l'offre détectée dans `chrome.storage.local` (`last_linkedin_job`) et affichage dans `console.log` du service worker pour vérification (sans Easy Apply, sans badge, sans bandeau UI).
- Mise à jour de `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`, `docs/decisions/README.md` et ajout de `docs/decisions/0003-linkedin-url-change-detection.md`.

## Fichiers modifiés ou créés

- Modifiés : `manifest.json`, `background.js`, `AGENTS.md`, `docs/00-context.md`, `docs/01-architecture.md`, `docs/03-roadmap.md`, `docs/decisions/README.md`
- Créés : `docs/decisions/0003-linkedin-url-change-detection.md`, `docs/handoffs/2026-12-12-antigravity-linkedin-job-detection.md`

## Vérifications exécutées

- Validation JSON de `manifest.json` (`manifest.json OK`), `node --check background.js` (`background.js OK`) et `node --check popup.js` (`popup.js OK`).
- **Non exécuté** : test manuel en direct sur une vraie page LinkedIn dans Chrome.

## Prochaines étapes recommandées

1. Recharger l'extension dans `chrome://extensions/`.
2. Cliquer sur « Inspecter les vues : service worker » puis naviguer d'offre en offre sur LinkedIn Jobs pour vérifier les logs `[Skills Manager] Offre LinkedIn détectée : { jobId, title, company, url, detectedAt }`.
