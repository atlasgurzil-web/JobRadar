# Architecture technique

## 1. Arborescence du projet

```text
JobRadar/
├── README.md                  # Point d'entrée humain
├── AGENTS.md                  # Point d'entrée universel pour les IA
├── manifest.json              # Configuration Chrome Manifest V3 (service worker ES module)
├── background.js              # Point d'entrée service worker + listeners Chrome synchrones
├── popup.html                 # Structure DOM de l'onglet (<script type="module" src="popup.js">)
├── popup.css                  # Styles et variables CSS
├── popup.js                   # Point d'entrée UI, état partagé, loadState() et câblage DOM
├── shared/
│   └── jobs.js                # Constantes linkedin_jobs, statuts et normalizeDocumentLabel()
├── background/
│   ├── url.js                 # extractLinkedInJobId(), buildCanonicalJobUrl(), isLinkedInJobsPage()
│   ├── jobs-storage.js        # File séquentielle storageQueue, trimStoredJobs(), enqueueJob*()
│   ├── page-extractors.js     # extractJobFromLinkedInPage() (autonome pour executeScript)
│   └── apply-listener.js      # attachEasyApplyClickListener() (autonome pour executeScript)
├── popup/
│   ├── constants.js           # STORAGE_KEYS, pagination, filtres, DEFAULT_SKILLS, PLATFORMS
│   ├── dates.js               # Formateurs Intl, clés de jour, purge 180 j et dates relatives
│   ├── dom.js                 # createStatusNotifier(), getSafeHttpsUrl(), createActionButton(), applyDateText()
│   ├── skills-backup.js       # Validation, déduplication, fusion, export et import JSON
│   ├── calendar.js            # Contrôleur calendrier (rendu mois, sélection jour, Aujourd'hui)
│   ├── jobs-db.js             # Contrôleur Base d'offres (filtres, pagination, rendu incrémental, CV/LM)
│   └── skills.js              # Contrôleur Skills (CRUD, lignes, clics plateformes)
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

Clés définies dans `STORAGE_KEYS` ([popup/constants.js](../popup/constants.js), réutilisant `LINKEDIN_JOBS_STORAGE_KEY` de [shared/jobs.js](../shared/jobs.js)) :
- `skills_list` : tableau d'objets `{ id: string, name: string }`.
  - Initialisé au premier lancement avec `DEFAULT_SKILLS` si absent (liste Frontend & Full-Stack de 30 skills, complétée une seule fois via `presets_seeded_v2` sans écraser les skills existants).
- `presets_seeded_v2` : booléen indiquant que la liste étendue v2 a déjà été fusionnée.
- `cell_clicks` : objet `{ "<skillId>::<platformLabel>": timestampMs }` enregistrant la dernière candidature par cellule du tableau.
- `day_clicks` : objet `{ "YYYY-MM-DD": { "<skillId>::<platformLabel>": timestampMs } }` conservant l'historique par jour (purgé au-delà de 180 jours dans [popup/dates.js](../popup/dates.js)) pour le filtre calendrier.
- `linkedin_jobs` ([background/jobs-storage.js](../background/jobs-storage.js)) : tableau (max 500 entrées, les plus récentes d'abord ; `trimStoredJobs()` protège en priorité les offres `envoyée`) des offres LinkedIn consultées, avec `jobId`, `title`, `company`, URL canonique `https://www.linkedin.com/jobs/view/<jobId>/`, `status` (`consultée` par défaut, `incertaine` au clic candidature, `envoyée` après confirmation), `applyType` (`simplifiée` | `normale`), `firstSeenAt`, `lastSeenAt`, `visitCount`, `lastApplyClickAt`, `appliedAt` et champs texte optionnels `cvLabel` / `coverLetterLabel` (max 60 caractères, absents si vides).

## 3. Flux principaux (modules ES vanilla sans bundler)

- **Chargement (`manifest.json` / `popup.html`)** : service worker déclaré avec `"type": "module"` (listeners Chrome enregistrés de façon synchrone au niveau racine de [background.js](../background.js)) et UI chargée par `<script type="module" src="popup.js"></script>`. Graphe d'imports strictement acyclique avec extensions `.js` explicites.
- **Ouverture ([background.js](../background.js))** : au clic sur l'icône de l'extension (`chrome.action.onClicked`), `chrome.tabs.create` ouvre `popup.html` dans un nouvel onglet.
- **Détection LinkedIn (`background.js` & `background/*`)** : sur `chrome.tabs.onUpdated` / `chrome.tabs.onActivated` ciblant `linkedin.com/jobs/...` (`currentJobId`, `selectedJobId`, `jobId` ou `/jobs/view/<slug>-<id>` via [background/url.js](../background/url.js)), `detectAndStoreJob()` exécute `extractJobFromLinkedInPage(expectedJobId)` ([background/page-extractors.js](../background/page-extractors.js), fonction 100 % autonome pour `executeScript`, avec nouvelle tentative suivie via `retriedIncompleteJobByTab`), puis `enqueueJobSave()` ([background/jobs-storage.js](../background/jobs-storage.js)) met à jour `linkedin_jobs` via la file séquentielle `storageQueue` / `runQueuedStorageTask()` (dédupliqué par `jobId`, URL canonique via `buildCanonicalJobUrl()`, délai anti-réécriture `REVISIT_COOLDOWN_MS` de 60 s). En parallèle, `ensureEasyApplyListener()` (suivi via `listenerInjectedTabs`) injecte `attachEasyApplyClickListener()` ([background/apply-listener.js](../background/apply-listener.js), fonction 100 % autonome) sur `linkedin.com/jobs/*` : détecte **Easy Apply / Candidature simplifiée** (`simplifiée`) et **Apply / Postuler** (`normale`), affiche un bandeau discret sur la page, passe l'offre en `incertaine` (`enqueueJobApplyClick()`, anti-rebond `APPLY_CLICK_COOLDOWN_MS` de 5 s), puis vérifie ponctuellement la confirmation d'envoi (`scheduleConfirmationCheck()`) pour passer en `envoyée` (`enqueueJobConfirmed()`). Les labels CV/lettre sont mis à jour via le message `UPDATE_JOB_DOCUMENTS` (`enqueueJobDocuments()` sur `storageQueue`, avec validation de l'origine extension, de `jobId` et des types `string`).
- **Base d'offres ([popup/jobs-db.js](../popup/jobs-db.js))** : l'écran principal reste épuré avec un bouton `Base d'offres (N)` (`openJobsDb()`) ouvrant la vue tableau (`Rôle`, `Entreprise`, `Type`, `Statut`, `Documents`, `Date`, `Lien`) par tranches de 50 lignes (`#load-more-jobs-btn`). La vue inclut des filtres par statut (`Toutes` / `Consultées` / `Envoyées` / `Incertaines` via `updateJobsFilterButtons()` et `setJobsFilter()`), un rendu incrémental préservant le DOM et le focus (`createJobsDbRow()`, `updateJobsDbRow()`, `renderJobsDbTable(preserveDom)`), une validation des liens externes (`getSafeHttpsUrl()` dans [popup/dom.js](../popup/dom.js)), et l'édition en ligne des labels CV/lettre sur une seule ligne active (`editingJobDocsId`, verrou `savingJobDocsId`, garde-fou `hasPendingJobsDbRender` via `handleJobsStorageChange()`). La zone `#status-msg` est placée directement sous `<main class="app">` pour être visible dans les deux vues.
- **Export / import JSON des skills ([popup/skills-backup.js](../popup/skills-backup.js))** : `exportSkillsToJson()` génère un fichier JSON daté (`buildSkillsBackupFilename()`). `importSkillsFromFile()` contrôle la taille (`MAX_IMPORT_FILE_BYTES`, 1 Mo), valide et déduplique les entrées (`validateAndDedupeImportedSkills()`), fusionne sans écraser les skills existants (`mergeSkillsLists()`), persiste via `chrome.storage.local.set` et affiche un message récapitulatif.
- **Calendrier ([popup/calendar.js](../popup/calendar.js))** : `renderCalendar()` affiche les jours du mois sélectionné (`<` / `>` via `changeMonth()`, et bouton rapide `Aujourd'hui` via `goToToday()`), avec aujourd'hui sélectionné par défaut (`selectedDayKey`). Cliquer sur un jour appelle `selectDay()`, qui bascule la sélection en place (`syncCalendarSelection()`) et déclenche `onDaySelected` (`updateAllPlatformDates()`).
- **Suivi par cellule ([popup/skills.js](../popup/skills.js) & [popup/dates.js](../popup/dates.js))** : au clic sur un `lien`, `recordApplication()` enregistre l'horodatage dans `cell_clicks` et `day_clicks`, et `formatRelativeWithTime()` affiche la date relative avec l'heure (`Auj. HH:MM`, `Hier HH:MM`, `Il y a Xj HH:MM`) dans la cellule du tableau.
- **CRUD ([popup/skills.js](../popup/skills.js))** : `addSkill()`, `toggleSkillMenu()` (affiche **Modifier** / **Supprimer** au clic sur le skill), `startEdit()` / `commitEdit()`, `requestDelete()` / `deleteSkill()` (avec confirmation obligatoire avant suppression), mis à jour de façon ciblée sur la ligne concernée (`updateSkillRows()`) avec délégation d'événements dans [popup.js](../popup.js) et persistés via `saveSkills()`.
- **Liens plateformes** : `createPlatformCell(platform, encodedSkill, skill, now, todayKey)` génère une cellule `<td>` par plateforme (`PLATFORMS`), contenant le lien cliquable `lien` et la date relative de la dernière postulation sur cette cellule :
  - `ln jobs` (LinkedIn Jobs)
  - `ln posts` (LinkedIn Posts)
  - `remotely` (We Work Remotely)
  - `twitter` (X / Twitter)
