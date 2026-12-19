# Feuille de route (Roadmap)

## État actuel : v1.1.0

- [x] Extension Chrome Manifest V3 (`manifest.json`)
- [x] Ouverture dans un nouvel onglet au clic sur l'icône (`background.js`)
- [x] Interface tableau 5 colonnes (`Skills`, `ln jobs`, `ln posts`, `remotely`, `twitter`) avec texte cliquable `lien` (`popup.html`, `popup.css`, `popup.js`)
- [x] Ligne de cartes calendrier cliquables des jours du mois au-dessus du tableau avec bouton `Aujourd'hui` et affichage permanent de tous les skills (`popup.html`, `popup.css`, `popup.js`)
- [x] Affichage de la date relative + heure de dernière postulation dans chaque cellule du tableau (`popup.css`, `popup.js`)
- [x] Gestion CRUD (ajouter, modifier/supprimer au clic sur le skill avec confirmation de suppression) et persistance `chrome.storage.local` (`popup.js`)
- [x] Liens cliquables par skill (`ln jobs`, `ln posts`, `remotely`, `twitter`)
- [x] Détection et base locale sans doublon des offres LinkedIn consultées, avec colonne `Rôle` (titre réel de l'offre) et bouton `Base d'offres (N)` (`manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`)
- [x] Allègement stockage et UI sans risque (URLs canoniques, suppression de `last_linkedin_job`, purge `day_clicks` 180 j, pagination `Base d'offres` par 50 et mises à jour DOM ciblées) (`background.js`, `popup.html`, `popup.css`, `popup.js`)
- [x] Génération des icônes (`icons/icon16.png`, `icon48.png`, `icon128.png`)
- [x] Hiérarchie documentaire multi-dev / multi-IA sans conflit
- [x] Détection des clics **Easy Apply / Candidature simplifiée** (`simplifiée`) et **Apply / Postuler** (`normale`) sur LinkedIn Jobs avec bandeau discret sur la page et anti-faux positifs filtres (`background.js`)
- [x] Statuts de candidature dans `linkedin_jobs` et `Base d'offres` : `consultée` par défaut, `incertaine` au clic candidature, `envoyée` après confirmation d'envoi d'une candidature simplifiée (`background.js`, `popup.html`, `popup.css`, `popup.js`)
- [x] Découpage de `background.js` et `popup.js` en 12 modules ES vanilla sans bundler ([ADR 0005](decisions/0005-split-js-es-modules.md) : `manifest.json`, `popup.html`, `shared/`, `background/`, `popup/`)

## À faire / À vérifier

- [x] Vérifier dans Chrome (`chrome://extensions`) la détection LinkedIn et la `Base d'offres` (validé par l'utilisateur sur `perf/safe-storage-and-ui`, fusionné dans `main`).
- [ ] Vérifier en direct dans Chrome (`chrome://extensions`) la détection `incertaine` et la confirmation `envoyée` sur des candidatures réelles (simplifiée et externe).
- [ ] Vérifier en direct dans Chrome (`chrome://extensions`) le CRUD complet des skills, le calendrier, l'export/import JSON, les filtres et labels CV/lettre de `Base d'offres` et l'ouverture des 4 liens sur cette version.
- [x] Traiter les points **Critique** (`C1`–`C4`), **Moyen** (`M1`–`M7`) et **Mineur** sûrs (1, 2, 4–12) relevés lors de l'audit du 2026-12-19 (`Mineur` 13 découpage de fichiers traité ensuite via [ADR 0005](decisions/0005-split-js-es-modules.md) ; reste volontairement hors périmètre : `Mineur` 3 `max-height`/sticky) : [audit](handoffs/2026-12-19-antigravity-audit-lecture-seule.md) · [correctifs](handoffs/2026-12-19-antigravity-chrome-live-fixes.md).

## Idées d'évolutions futures (backlog)

- [x] Filtres dans `Base d'offres` (Toutes / Consultées / Envoyées / Incertaines) (`popup.html`, `popup.css`, `popup.js`).
- [x] Enregistrement et affichage des documents utilisés (CV / lettre : labels courts optionnels dans `linkedin_jobs`) par offre (`background.js`, `popup.html`, `popup.css`, `popup.js`).
- [x] Export / import JSON de la liste de skills (sauvegarde manuelle, fusion par défaut) (`popup.html`, `popup.css`, `popup.js`).
- [ ] Synchronisation optionnelle via `chrome.storage.sync`.
