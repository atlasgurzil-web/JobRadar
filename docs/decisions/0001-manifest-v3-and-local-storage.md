# 0001 — Manifest V3, stockage local et injection à la demande

- **Date** : 2026-12-11
- **Auteur** : Antigravity
- **Statut** : Acceptée

## Contexte

L'extension doit stocker des compétences éditables (ajouter, modifier, supprimer) et remplir des champs `skills` sur des pages web tout en restant simple, sans serveur ni permissions intrusives.

## Décision

1. **Manifest V3** sans bundler ni dépendances externes (HTML/CSS/JS vanilla).
2. **`chrome.storage.local`** pour stocker `skills_list` et `fill_mode` sans dépendre de la connexion à un compte Chrome ni des quotas plus stricts de `chrome.storage.sync`.
3. **`activeTab` + `scripting`** (`chrome.scripting.executeScript` avec `allFrames: true`) déclenchés uniquement au clic sur **Remplir le champ**, au lieu d'un `content_script` permanent sur `<all_urls>`.

## Conséquences

- **Positif** : installation immédiate, zéro étape de build, respect de la vie privée (aucun accès aux pages tant que l'utilisateur ne clique pas), compatibilité avec les formulaires dans des `iframe`.
- **Limites** : les données ne sont pas synchronisées automatiquement entre deux ordinateurs (une future option export/import JSON ou `chrome.storage.sync` est prévue dans [../03-roadmap.md](../03-roadmap.md)).
