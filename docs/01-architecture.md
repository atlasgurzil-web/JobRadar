# Architecture technique

## 1. Arborescence du projet

```text
project med/
├── README.md                  # Point d'entrée humain
├── AGENTS.md                  # Point d'entrée universel pour les IA
├── manifest.json              # Configuration Chrome Manifest V3
├── background.js              # Onglet extension + détection offres LinkedIn
├── popup.html                 # Structure DOM de l'onglet (tableau 5 colonnes)
├── popup.css                  # Styles et variables CSS
├── popup.js                   # Logique CRUD et liens plateformes
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── docs/
    ├── 00-context.md          # Vision et périmètre
    ├── 01-architecture.md     # Ce document
    ├── 02-conventions.md      # Conventions et protocole anti-conflit
    ├── 03-roadmap.md          # Suivi des tâches et évolutions
    ├── decisions/             # ADR (un fichier par décision)
    └── handoffs/              # Passations (un fichier par session)
```

## 2. Modèle de données (`chrome.storage.local`)

Clés définies dans `STORAGE_KEYS` ([popup.js](../popup.js)) :
- `skills_list` : tableau d'objets `{ id: string, name: string }`.
  - Initialisé au premier lancement avec `DEFAULT_SKILLS` si absent (liste Frontend & Full-Stack de 30 skills, complétée une seule fois via `presets_seeded_v2` sans écraser les skills existants).
- `presets_seeded_v2` : booléen indiquant que la liste étendue v2 a déjà été fusionnée.
- `cell_clicks` : objet `{ "<skillId>::<platformLabel>": timestampMs }` enregistrant la dernière candidature par cellule du tableau.
- `day_clicks` : objet `{ "YYYY-MM-DD": { "<skillId>::<platformLabel>": timestampMs } }` conservant l'historique par jour (purgé au-delà de 180 jours dans `popup.js`) pour le filtre calendrier.
- `linkedin_jobs` (`background.js`) : tableau (max 500 entrées, les plus récentes d'abord) des offres LinkedIn consultées, avec URL canonique `https://www.linkedin.com/jobs/view/<jobId>/`, `status` (`consultée` par défaut, `incertaine` au clic candidature, `envoyée` après confirmation), `applyType` (`simplifiée` | `normale`), `lastApplyClickAt`, `appliedAt` et champs texte optionnels `cvLabel` / `coverLetterLabel` (max 60 caractères, absents si vides).

## 3. Flux principaux (`background.js` et `popup.js`)

- **Ouverture (`background.js`)** : au clic sur l'icône de l'extension (`chrome.action.onClicked`), `chrome.tabs.create` ouvre `popup.html` dans un nouvel onglet.
- **Détection LinkedIn (`background.js` & `popup.js`)** : sur `chrome.tabs.onUpdated` / `chrome.tabs.onActivated` ciblant `linkedin.com/jobs/...` (`currentJobId`, `selectedJobId`, `jobId` ou `/jobs/view/<slug>-<id>`), `detectAndStoreJob()` exécute `extractJobFromLinkedInPage(expectedJobId)`, puis `enqueueJobSave()` met à jour `linkedin_jobs` (dédupliqué par `jobId`, URL canonique via `buildCanonicalJobUrl()`, délai anti-réécriture de 60 s si déjà en tête). En parallèle, `ensureEasyApplyListener()` injecte `attachEasyApplyClickListener()` sur `linkedin.com/jobs/*` (écouteur `click` en phase capture sans faux positifs de filtres) : détecte **Easy Apply / Candidature simplifiée** (`simplifiée`) et **Apply / Postuler** (`normale`), affiche un bandeau discret sur la page, passe l'offre en `incertaine` (`enqueueJobApplyClick()`), puis vérifie ponctuellement la confirmation d'envoi (`scheduleConfirmationCheck()`) pour passer en `envoyée` (`enqueueJobConfirmed()`). Dans `popup.js`, l'écran principal reste épuré avec un bouton `Base d'offres (N)` (`openJobsDb()`) ouvrant la vue tableau (`renderJobsDbTable()`) avec les colonnes `Rôle`, `Entreprise`, `Type`, `Statut`, `Documents`, `Date` et `Lien`, par tranches de 50 lignes (`#load-more-jobs-btn`) uniquement à la demande. Les labels courts CV/lettre sont édités en ligne sur une seule ligne active (`editingJobDocsId`) et enregistrés via le message `UPDATE_JOB_DOCUMENTS` (`enqueueJobDocuments()` sur `storageQueue` dans `background.js`).
- **Calendrier (`popup.js`)** : `renderCalendar()` affiche les jours du mois sélectionné (`<` / `>` via `changeMonth()`, et bouton rapide `Aujourd'hui` via `goToToday()`), avec aujourd'hui sélectionné par défaut (`selectedDayKey`). Cliquer sur un jour appelle `selectDay()`, qui bascule la sélection en place (`syncCalendarSelection()`) et rafraîchit uniquement les dates affichées (`updateAllPlatformDates()`).
- **Suivi par cellule (`popup.js`)** : au clic sur un `lien`, `recordApplication()` enregistre l'horodatage dans `cell_clicks` et `day_clicks`, et `formatRelativeWithTime()` affiche la date relative avec l'heure (`Auj. HH:MM`, `Hier HH:MM`, `Il y a Xj HH:MM`) dans la cellule du tableau.
- **CRUD (`popup.js`)** : `addSkill()`, `toggleSkillMenu()` (affiche **Modifier** / **Supprimer** au clic sur le skill), `startEdit()` / `commitEdit()`, `requestDelete()` / `deleteSkill()` (avec confirmation obligatoire avant suppression), mis à jour de façon ciblée sur la ligne concernée (`updateSkillRows()`) avec délégation d'événements et persistés via `saveSkills()`.
- **Liens plateformes** : `createPlatformCell(platform, encodedSkill, skill, now, todayKey)` génère une cellule `<td>` par plateforme (`PLATFORMS`), contenant le lien cliquable `lien` et la date relative de la dernière postulation sur cette cellule :
  - `ln jobs` (LinkedIn Jobs)
  - `ln posts` (LinkedIn Posts)
  - `remotely` (We Work Remotely)
  - `twitter` (X / Twitter)
