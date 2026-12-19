# AGENTS.md — Instructions universelles pour les IA

Ce fichier est le point d'entrée de contexte pour **toute IA** intervenant sur ce projet.

## 1. Lecture obligatoire avant toute modification

Lire dans cet ordre (fichiers courts, zéro redondance) :
1. [docs/00-context.md](docs/00-context.md) — But et périmètre du projet.
2. [docs/01-architecture.md](docs/01-architecture.md) — Fichiers et stockage local.
3. [docs/02-conventions.md](docs/02-conventions.md) — Conventions et règles anti-conflits.
4. Le dernier fichier dans [docs/handoffs/](docs/handoffs/README.md) — Ce qui vient d'être fait et ce qui reste à tester.

## 2. Règles strictes pour les agents

- **Zéro improvisation** : Faire uniquement et exactement ce que l'utilisateur demande. Ne pas ajouter, renommer, supprimer ou modifier autre chose sans demande explicite ; en cas de doute, demander avant d'agir.
- **PC lent (performance prioritaire)** : Le PC de l'utilisateur est lent. Ne rien ajouter qui puisse le ralentir (pas d'animations lourdes, pas de polling, pas de scripts en arrière-plan inutiles, pas de bibliothèques lourdes, pas de re-rendus ou requêtes coûteuses ; garder l'extension la plus légère possible et l'ouvrir dans un onglet plutôt qu'un menu popup). Si quelque chose risque de ralentir le PC, prévenir l'utilisateur **avant** d'agir et proposer une alternative légère.
- **Langue** : Répondre à l'utilisateur en français, de façon claire et concise.
- **Simplicité** : Pas de framework, pas de bundler, pas de sur-ingénierie. Le projet est en HTML/CSS/JS vanilla (Manifest V3).
- **Source de vérité unique (SSOT)** : Ne jamais copier le contenu d'un fichier `.md` dans un autre ; faire un lien relatif.
- **Zéro conflit Git / multi-agents** :
  - Pour une décision d'architecture : créer un nouveau fichier dans `docs/decisions/NNNN-titre.md` (ne pas réécrire l'historique des anciens ADR).
  - Pour un compte-rendu de session / passation : créer un nouveau fichier dans `docs/handoffs/YYYY-MM-DD-<agent-ou-dev>-<sujet>.md` au lieu d'éditer un journal global partagé.
  - Ne modifier `docs/01-architecture.md` ou `docs/03-roadmap.md` que si la structure du code ou le statut d'une tâche a réellement changé.
- **Vérification minimale avant de conclure** :
  - Valider `manifest.json` (JSON valide).
  - Vérifier la syntaxe JS avec `node --check` sur `background.js`, `popup.js` et tous les modules dans `shared/`, `background/` et `popup/`.
  - Ne jamais affirmer qu'un test navigateur a réussi sans l'avoir réellement exécuté.

## 3. Carte rapide du code

- `manifest.json` — Configuration Manifest V3 (`storage`, `tabs`, `scripting`, accès `https://*.linkedin.com/*`, service worker `background.js` en `"type": "module"`).
- `background.js` + `background/` — Point d'entrée service worker (listeners Chrome synchrones), utilitaires URL, file séquentielle `linkedin_jobs` et fonctions autonomes injectées dans LinkedIn.
- `shared/` — Constantes et utilitaires partagés entre service worker et UI (`shared/jobs.js`).
- `popup.html` / `popup.css` — Interface en onglet de l'extension (`<script type="module" src="popup.js">`, vues `Mes Skills` et `Base d'offres`).
- `popup.js` + `popup/` — Point d'entrée UI, état partagé, `loadState()`, câblage DOM et contrôleurs modulaires (calendrier, skills/CRUD, export/import JSON, `Base d'offres`).
- `icons/` — Icônes PNG (`icon16.png`, `icon48.png`, `icon128.png`).
