# Décisions d'architecture (ADR)

Chaque décision structurante possède son propre fichier numéroté (`NNNN-titre-court.md`) pour éviter tout conflit lors de travaux parallèles.

## Règle

- Ne jamais réécrire un ADR passé pour changer d'avis : créer un nouvel ADR qui remplace/complète le précédent et noter son statut (`Acceptée`, `Remplacée par NNNN`).

## Index

- [0001-manifest-v3-and-local-storage.md](0001-manifest-v3-and-local-storage.md) — Choix de Manifest V3, `chrome.storage.local` et injection à la demande (`activeTab` + `scripting`).
- [0002-remove-page-autofill.md](0002-remove-page-autofill.md) — Suppression du remplissage de page et des permissions `activeTab` / `scripting` (remplace la partie injection de 0001).
- [0003-linkedin-url-change-detection.md](0003-linkedin-url-change-detection.md) — Détection ponctuelle des offres LinkedIn sur `tabs.onUpdated` sans `content_script` ni `MutationObserver` permanent.
- [0004-safe-storage-and-ui-optimizations.md](0004-safe-storage-and-ui-optimizations.md) — Conservation de la détection de `main` avec normalisation des URLs, suppression de `last_linkedin_job`, pagination UI et mises à jour DOM ciblées.
- [0005-split-js-es-modules.md](0005-split-js-es-modules.md) — Découpage de `background.js` et `popup.js` en 12 modules ES vanilla (sans bundler ni cycle) avec `"type": "module"` MV3.

## Modèle rapide

```markdown
# NNNN — Titre de la décision

- **Date** : YYYY-MM-DD
- **Auteur** : Nom / Agent
- **Statut** : Acceptée

## Contexte
Pourquoi cette question s'est posée.

## Décision
Ce qui a été choisi.

## Conséquences
Impacts positifs, limites et compromis.
```
