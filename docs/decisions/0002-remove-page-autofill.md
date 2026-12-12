# 0002 — Suppression du remplissage sur page et de ses dépendances

- **Date** : 2026-12-11
- **Auteur** : Antigravity
- **Statut** : Acceptée (remplace la partie injection de [0001-manifest-v3-and-local-storage.md](0001-manifest-v3-and-local-storage.md))

## Contexte

L'utilisateur souhaite retirer la fonctionnalité « Remplir le champ » et toutes ses dépendances associées.

## Décision

1. Supprimer les permissions `activeTab` et `scripting` de `manifest.json` (seule `storage` est conservée).
2. Supprimer `fillOnActivePage()` et `injectSkillsIntoPage()` de `popup.js`, ainsi que le bouton `#fill-btn` et l'option `tags` de `popup.html`.
3. Simplifier l'option de format restante pour la copie presse-papiers (`copy-format` / `copy_format` : `"comma"` ou `"newline"`).

## Conséquences

- **Positif** : extension encore plus simple, surface de permissions minimale (`storage` uniquement), aucun accès aux pages web.
- **Limites** : l'insertion dans un formulaire se fait désormais par copier-coller depuis le popup.
