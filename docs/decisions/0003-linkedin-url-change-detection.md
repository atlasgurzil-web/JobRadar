# 0003 — Détection minimale des offres LinkedIn sur changement d'URL

- **Date** : 2026-12-12
- **Auteur** : Antigravity
- **Statut** : Acceptée

## Contexte

L'utilisateur souhaite détecter chaque changement d'offre d'emploi ouverte sur LinkedIn (`title`, `company`, `url`) sans ralentir son PC (aucune surveillance permanente ni `MutationObserver` continu sur LinkedIn) et sans ajouter de badge, de bandeau ni de détection Easy Apply pour l'instant.

## Décision

1. Ajouter `tabs`, `scripting` et `host_permissions` (`https://www.linkedin.com/*`) dans `manifest.json`.
2. Écouter `chrome.tabs.onUpdated` dans `background.js` uniquement pour les URLs `linkedin.com/jobs` comportant un `currentJobId` ou `/jobs/view/<id>`.
3. Déclencher une lecture ponctuelle via `chrome.scripting.executeScript` (`extractJobFromLinkedInPage`) avec une attente bornée (max 6 tentatives espacées de 500 ms) jusqu'à ce que le titre et l'entreprise soient présents, puis enregistrer `{ jobId, title, company, url, detectedAt }` dans `chrome.storage.local` (`last_linkedin_job`) et journaliser en console.

## Conséquences

- **Positif** : zéro script permanent sur LinkedIn, pas de `MutationObserver`, impact négligeable sur un PC lent, vérifiable directement dans la console du service worker.
- **Limites** : dépend des sélecteurs DOM actuels de LinkedIn pour le titre et l'entreprise.
