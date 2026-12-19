# Contexte du projet

## 1. Vision

**Skills Manager** est une extension Chrome légère permettant à l'utilisateur de gérer une liste de compétences (`skills`) dans un tableau et d'ouvrir directement une recherche pour chaque skill sur les plateformes ciblées.

## 2. Besoins principaux

- **Gérer ses skills** : ajouter, modifier (en ligne), supprimer et sauvegarder manuellement la liste (export / import JSON avec fusion sans doublon).
- **Calendrier** : ligne horizontale des jours du mois en cours (navigation `<` `>` et bouton rapide `Aujourd'hui`) au-dessus du tableau ; tous les skills et liens restent affichés sur chaque jour, avec les dates de postulation du jour sélectionné (et aujourd'hui sélectionné par défaut).
- **Tableau 5 colonnes** :
  - Colonne `Skills` : nom du skill ; cliquer sur un skill affiche les choix **Modifier** et **Supprimer** (avec confirmation obligatoire avant suppression pour protéger l'historique).
  - Colonnes `ln jobs`, `ln posts`, `remotely`, `twitter` : chaque cellule contient le mot cliquable `lien` ouvrant la recherche pour ce skill, ainsi que la date relative (avec l'heure) du dernier clic sur cette cellule.

- **Base d'offres LinkedIn** : enregistrer automatiquement sans doublon chaque offre d'emploi ouverte sur LinkedIn (`linkedin.com/jobs/...`) dans `chrome.storage.local` sans encombrer l'écran principal, avec un bouton **Base d'offres (N)** pour consulter le tableau de toutes les offres enregistrées (colonne **Rôle** contenant le titre exact de l'offre, statuts `consultée` / `incertaine` / `envoyée`, filtres par statut et labels courts optionnels **CV / lettre** par offre).

## 3. Contraintes techniques

- **Zéro dépendance externe** : fonctionne directement en HTML/CSS/JS vanilla sans étape de build (`npm install` non requis pour exécuter l'extension).
- **Permissions minimales** : `storage`, `tabs`, `scripting` et `https://*.linkedin.com/*` uniquement (aucun script permanent sur les pages web).
- **Confidentialité** : toutes les données restent localement dans `chrome.storage.local`.
