# Architecture technique

## 1. Arborescence du projet

```text
JobRadar/
├── README.md                  # Point d'entrée humain
├── AGENTS.md                  # Point d'entrée universel pour les IA
├── manifest.json              # Configuration Chrome Manifest V3
├── background.js              # Onglet extension + détection offres/candidatures LinkedIn
├── popup.html                 # Structure DOM de l'onglet (vues Mes Skills et Base d'offres)
├── popup.css                  # Styles et variables CSS
├── popup.js                   # CRUD, calendrier, liens, export/import JSON et Base d'offres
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
- `linkedin_jobs` (`background.js`) : tableau (max 500 entrées, les plus récentes d'abord ; `trimStoredJobs()` protège en priorité les offres `envoyée`) des offres LinkedIn consultées, avec `jobId`, `title`, `company`, URL canonique `https://www.linkedin.com/jobs/view/<jobId>/`, `status` (`consultée` par défaut, `incertaine` au clic candidature, `envoyée` après confirmation), `applyType` (`simplifiée` | `normale`), `firstSeenAt`, `lastSeenAt`, `visitCount`, `lastApplyClickAt`, `appliedAt` et champs texte optionnels `cvLabel` / `coverLetterLabel` (max 60 caractères, absents si vides).

## 3. Flux principaux (`background.js` et `popup.js`)

- **Ouverture (`background.js`)** : au clic sur l'icône de l'extension (`chrome.action.onClicked`), `chrome.tabs.create` ouvre `popup.html` dans un nouvel onglet.
- **Détection LinkedIn (`background.js`)** : sur `chrome.tabs.onUpdated` / `chrome.tabs.onActivated` ciblant `linkedin.com/jobs/...` (`currentJobId`, `selectedJobId`, `jobId` ou `/jobs/view/<slug>-<id>`), `detectAndStoreJob()` exécute `extractJobFromLinkedInPage(expectedJobId)` (avec nouvelle tentative suivie via `retriedIncompleteJobByTab` si les métadonnées sont incomplètes), puis `enqueueJobSave()` met à jour `linkedin_jobs` via la file séquentielle `storageQueue` / `runQueuedStorageTask()` (dédupliqué par `jobId`, URL canonique via `buildCanonicalJobUrl()`, délai anti-réécriture `REVISIT_COOLDOWN_MS` de 60 s). En parallèle, `ensureEasyApplyListener()` (suivi via `listenerInjectedTabs`) injecte `attachEasyApplyClickListener()` sur `linkedin.com/jobs/*` (écouteur `click` en phase capture sans faux positifs de filtres) : détecte **Easy Apply / Candidature simplifiée** (`simplifiée`) et **Apply / Postuler** (`normale`), affiche un bandeau discret sur la page, passe l'offre en `incertaine` (`enqueueJobApplyClick()`, anti-rebond `APPLY_CLICK_COOLDOWN_MS` de 5 s), puis vérifie ponctuellement la confirmation d'envoi (`scheduleConfirmationCheck()`) pour passer en `envoyée` (`enqueueJobConfirmed()`). Les labels CV/lettre sont mis à jour via le message `UPDATE_JOB_DOCUMENTS` (`enqueueJobDocuments()` sur `storageQueue`, avec validation de l'origine extension, de `jobId` et des types `string`).
- **Base d'offres (`popup.js`)** : l'écran principal reste épuré avec un bouton `Base d'offres (N)` (`openJobsDb()`) ouvrant la vue tableau (`Rôle`, `Entreprise`, `Type`, `Statut`, `Documents`, `Date`, `Lien`) par tranches de 50 lignes (`#load-more-jobs-btn`). La vue inclut des filtres par statut (`Toutes` / `Consultées` / `Envoyées` / `Incertaines` via `updateJobsFilterButtons()` et `setJobsFilter()`), un rendu incrémental préservant le DOM et le focus (`createJobsDbRow()`, `updateJobsDbRow()`, `renderJobsDbTable(preserveDom)`), une validation des liens externes (`getSafeHttpsUrl()`), et l'édition en ligne des labels CV/lettre sur une seule ligne active (`editingJobDocsId`, verrou `savingJobDocsId`, garde-fou `hasPendingJobsDbRender` dans `chrome.storage.onChanged`). La zone `#status-msg` est placée directement sous `<main class="app">` pour être visible dans les deux vues.
- **Export / import JSON des skills (`popup.js`)** : `exportSkillsToJson()` génère un fichier JSON daté (`buildSkillsBackupFilename()`). `importSkillsFromFile()` contrôle la taille (`MAX_IMPORT_FILE_BYTES`, 1 Mo), valide et déduplique les entrées (`validateAndDedupeImportedSkills()`), fusionne sans écraser les skills existants (`mergeSkillsLists()`), persiste via `saveSkills()` et affiche un message récapitulatif.
- **Calendrier (`popup.js`)** : `renderCalendar()` affiche les jours du mois sélectionné (`<` / `>` via `changeMonth()`, et bouton rapide `Aujourd'hui` via `goToToday()`), avec aujourd'hui sélectionné par défaut (`selectedDayKey`). Cliquer sur un jour appelle `selectDay()`, qui bascule la sélection en place (`syncCalendarSelection()`) et rafraîchit uniquement les dates affichées (`updateAllPlatformDates()`).
- **Suivi par cellule (`popup.js`)** : au clic sur un `lien`, `recordApplication()` enregistre l'horodatage dans `cell_clicks` et `day_clicks`, et `formatRelativeWithTime()` affiche la date relative avec l'heure (`Auj. HH:MM`, `Hier HH:MM`, `Il y a Xj HH:MM`) dans la cellule du tableau.
- **CRUD (`popup.js`)** : `addSkill()`, `toggleSkillMenu()` (affiche **Modifier** / **Supprimer** au clic sur le skill), `startEdit()` / `commitEdit()`, `requestDelete()` / `deleteSkill()` (avec confirmation obligatoire avant suppression), mis à jour de façon ciblée sur la ligne concernée (`updateSkillRows()`) avec délégation d'événements et persistés via `saveSkills()`.
- **Liens plateformes** : `createPlatformCell(platform, encodedSkill, skill, now, todayKey)` génère une cellule `<td>` par plateforme (`PLATFORMS`), contenant le lien cliquable `lien` et la date relative de la dernière postulation sur cette cellule :
  - `ln jobs` (LinkedIn Jobs)
  - `ln posts` (LinkedIn Posts)
  - `remotely` (We Work Remotely)
  - `twitter` (X / Twitter)
