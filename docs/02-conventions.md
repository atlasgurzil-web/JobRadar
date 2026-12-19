# Conventions & Protocole Anti-Conflit

Ce document définit comment plusieurs développeurs et plusieurs IA peuvent travailler sur ce dépôt sans jamais provoquer de conflits de fusion ni perdre le contexte.

## 1. Règles anti-conflit (Documentation & Git)

1. **Source de vérité unique (SSOT)** :
   - Une information = un seul endroit. Ne jamais dupliquer la liste des fichiers ou les règles dans plusieurs `.md` ; utiliser des liens relatifs.
2. **Fichiers append-only par création (zéro collision)** :
   - **Décisions (`docs/decisions/`)** : ne pas modifier un ADR accepté pour ajouter une nouvelle décision ; créer un nouveau fichier `NNNN-titre-court.md`.
   - **Passations (`docs/handoffs/`)** : ne jamais tenir un unique fichier `JOURNAL.md` ou `NOTES.md` édité par tout le monde. Chaque session crée son propre fichier `YYYY-MM-DD-<auteur>-<sujet>.md`.
3. **Mises à jour ciblées des docs de référence** :
   - Ne modifier `docs/01-architecture.md` que lors d'un ajout/suppression/renommage de fichier, de clé de stockage ou de flux majeur.
   - Ne modifier `docs/03-roadmap.md` que pour changer l'état d'une tâche (`[ ]` -> `[x]`) ou en ajouter une nouvelle.
4. **Périmètre des modifications de code** :
   - Garder les fonctions courtes, avec retours anticipés et sans duplication.
   - Si un module JS (`background.js`, `popup.js`, `shared/`, `background/`, `popup/`) dépasse ~500 lignes lors d'évolutions futures, extraire un module dédié plutôt que d'empiler dans un seul fichier.

## 2. Conventions de code

- **JS** : ES2020+ vanilla, `const` par défaut, `let` si réassigné, jamais `var`, `async/await` plutôt que chaînes `.then()`.
- **CSS** : variables dans `:root`, contraste lisible, états `:focus-visible` conservés sur tous les éléments interactifs.
- **HTML** : attributs `aria-label` et `role="status"` maintenus pour l'accessibilité.

## 3. Protocole de fin de session (Humain ou IA)

Avant de terminer une session qui modifie le projet :
1. Exécuter les vérifications :
   - Validation JSON de `manifest.json`
   - `node --check` sur tous les fichiers `.js` (`background.js`, `popup.js`, `shared/*.js`, `background/*.js`, `popup/*.js`)
2. Mettre à jour `docs/03-roadmap.md` si une tâche a avancé.
3. Créer un fichier dans `docs/handoffs/YYYY-MM-DD-<auteur>-<sujet>.md` résumant :
   - Ce qui a été fait (fichiers touchés)
   - Ce qui a été vérifié (et ce qui ne l'a pas été)
   - La prochaine étape recommandée
