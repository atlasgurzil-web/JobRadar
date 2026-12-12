# 0004 — Filtrage `webNavigation` et allègement du stockage / rendu UI

- **Date** : 2026-12-12
- **Auteur** : Antigravity
- **Statut** : Acceptée (remplace l'écoute globale `tabs.onUpdated` de 0003)

## Contexte

L'écoute globale de `chrome.tabs.onUpdated` et `chrome.tabs.onActivated` dans `background.js` réveillait le service worker sur tous les onglets du navigateur, tandis que la boucle de sélecteurs `[class*="..."]` sur tout `document`, le stockage d'URLs brutes avec paramètres de tracking et les re-rendus complets de `popup.js` pénalisaient un PC lent.

## Décision

1. Ajouter la permission `webNavigation` dans `manifest.json` et remplacer `chrome.tabs.onUpdated` / `chrome.tabs.onActivated` par `chrome.webNavigation.onCompleted` et `chrome.webNavigation.onHistoryStateUpdated` avec un filtre strict `LINKEDIN_JOBS_URL_FILTER` (`linkedin.com/jobs` et `*.linkedin.com/jobs`, `frameId === 0`).
2. Cibler l'extraction DOM (`extractJobFromLinkedInPage`) sur le conteneur détail / top-card avec des sélecteurs exacts en priorité, réduire le nombre d'itérations via un backoff (`[300, 500, 800, 1100]` ms) et réserver les sélecteurs `[class*="..."]` au repli final.
3. Normaliser l'URL enregistrée (`https://www.linkedin.com/jobs/view/<jobId>/`), supprimer la clé obsolète `last_linkedin_job` et éviter les réécritures redondantes à moins de 60 s si l'offre est déjà en tête de liste.
4. Dans `popup.js`, paginer la `Base d'offres` par tranches de 50 lignes (`#load-more-jobs-btn`), purger `day_clicks` au-delà de 180 jours, déléguer les écouteurs d'événements et mettre à jour en place les lignes/cellules modifiées.

## Conséquences

- **Positif** : zéro réveil du service worker hors `linkedin.com/jobs`, empreinte CPU/DOM/stockage fortement réduite sur PC lent, tout en conservant zéro script permanent injecté sur les pages web.
- **Limites** : nécessite la permission `webNavigation` lors du rechargement de l'extension dans `chrome://extensions/`.
