# Passation — 2026-12-19 (Antigravity — Correctifs d'audit sur `fix/chrome-live-checks`)

## Contexte

Correction des points listés dans [2026-12-19-antigravity-audit-lecture-seule.md](2026-12-19-antigravity-audit-lecture-seule.md) sur une nouvelle branche `fix/chrome-live-checks` créée depuis `main` (`2e0acea`), en conservant HTML/CSS/JS vanilla léger (sans dépendance, sans polling permanent ni `MutationObserver`).

## Ce qui a été fait

### Critique (`C1`–`C4`)
- **C1 (`background.js`)** : suppression du test `/\bapplied\b/` et `"candidature envoyée"` sur toute la zone de description (`.scaffold-layout__detail`, `.jobs-details__main-content`) ; confirmation limitée aux conteneurs dédiés (`[role="dialog"]`, `.artdeco-modal`, `.artdeco-inline-feedback--success`, `.jobs-s-apply`, `.jobs-apply-button--top-card` et nouveaux `.artdeco-toast-item`), et `/\bapplied\b/` limité à `.artdeco-inline-feedback--success, .jobs-s-apply`.
- **C2 (`background.js`)** : ajout de `runQueuedStorageTask()` pour dissocier la file `storageQueue` de la promesse retournée (`storageQueue = task.catch(() => {})`) afin qu'une erreur de stockage ne bloque plus jamais la file.
- **C3 (`background.js`)** : séparation des sélecteurs top-card (`TOP_*`) et des sélecteurs génériques scopés au panneau de détail (`SCOPED_*` dans `getDetailRoot()`), suppression de `[class*="job-title"]` nu et de `.scaffold-layout__detail h2`, `getDetailRoot()` retourne `null` au lieu de `document` sur `/jobs/view/` si aucun conteneur principal n'existe, `cardFallback` priorisé lorsque `!isDetailSynced`, et fallback `document.title` restreint aux pages `/jobs/view/`.
- **C4 (`background.js`)** : remplacement de tous les `innerText` par `textContent` dans `attachEasyApplyClickListener()`.

### Moyen (`M1`–`M7`)
- **M1 (`background.js`)** : cache en mémoire `listenerInjectedTabs` (vidé sur `loading` et `tabs.onRemoved`), pas d'injection pendant `status === "loading"`, et exclusion des onglets `tab.discarded` dans `detectExistingLinkedInTab()` et `tabs.onActivated`.
- **M2 (`background.js`)** : exclusion de `[role="dialog"], .artdeco-modal, .jobs-easy-apply-modal` dans `detectApplyType()`, suppression du blocage aveugle sur `"filter"`/`"filtre"` (ex. *"Apply to Water Filter Engineer"*), ajout de `"envoyer ma candidature"` à `submitLabels`, filtrage des toasts `.artdeco-toast-item` préexistants (`preExistingToasts`), annulation des timers si le `jobId` change (avec paliers bornés `600 / 1500 / 3000 / 5000` ms), et garde `getCurrentPageJobId()` avant tout bandeau ou `sendMessage`.
- **M3 (`background.js`, `popup.js`)** : cooldown `APPLY_CLICK_COOLDOWN_MS` (5 s) sur les clics identiques dans `enqueueJobApplyClick()`, retour anticipé dans `enqueueJobConfirmed()` si déjà `envoyée` avec métadonnées complètes, extension de `REVISIT_COOLDOWN_MS` à tout `existingIndex !== -1` inchangé dans `enqueueJobSave()`, et mise à jour DOM non destructive (`renderJobsDbTable(true)` via `data-job-id`) pour préserver le focus et le scroll.
- **M4 (`background.js`)** : retour anticipé dans `enqueueJobApplyClick()` si `prev.status === "envoyée"`, préservation de `prev.appliedAt || now`, `visitCount` non incrémenté lors du remplissage d'un placeholder vide récent, retry unique des offres sans `company` (`retriedIncompleteJobByTab`), et `trimStoredJobs()` préservant les offres `envoyée` avant d'éjecter les plus anciennes non envoyées.
- **M5 (`background.js`, `popup.js`)** : validation `/^\d+$/` sur `paramId`, test `pathname === "/jobs" || pathname.startsWith("/jobs/")`, vérification `sender?.id === chrome.runtime.id`, `isLinkedInJobsPage(sender?.tab?.url)`, `isLinkedInJobsPage(targetUrl)` et liste blanche `applyType` dans `onMessage` ; helper `getSafeHttpsUrl()` dans `popup.js` (affiche `—` au lieu d'un lien `#` si l'URL est absente ou non `https://`).
- **M6 (`popup.js`)** : `try/catch` sur les écritures `chrome.storage.local.set` avec commit mémoire uniquement après succès (et rollback optimiste sur `recordApplication()`), plus synchronisation multi-onglets de `skills_list`, `cell_clicks` et `day_clicks` dans `chrome.storage.onChanged` (avec conservation du brouillon et de la sélection lors d'une édition en cours).
- **M7 (`popup.js`)** : gestion du focus dans `openJobsDb()` / `closeJobsDb()`, restauration ciblée du focus dans `updateSkillRows()` et après `deleteSkill()`, `aria-label` explicites sur les liens d'offres et les cartes jour, et `aria-current="date"` sur aujourd'hui.

### Mineur retenus (1, 2, 4–12)
- `popup.css` : `--danger: #b91c1c` (contraste `5,91:1` sur `#fef2f2` et `5,30:1` sur `#fee2e2`), `.btn-action-confirm-danger:hover` à `#991b1b`, `outline: 2px solid transparent` sur `:focus-visible`.
- `popup.html` : `<main class="app">`, `scope="col"` sur les `<th>`, `aria-live="polite"` sur `#calendar-month-label`, `role="group" aria-label="Jours du mois"` sur `#calendar-days`.
- `popup.js` : détection du passage de minuit (`renderedTodayKey`), purge `day_clicks` active même sous 180 clés, priorité `job.appliedAt || job.lastApplyClickAt || job.lastSeenAt || job.firstSeenAt`, `.trim()` dans `isDuplicate()`, prise en charge d'`auxclick` (clic molette) sur `.platform-link`, et pas de réécriture de `skills_list` pendant `presets_seeded_v2` si `additions.length === 0`.
- `background.js` : suppression des `console.log` de debug.
- `manifest.json` : description mise à jour (retrait de `"et copier"`).

### Volontairement non modifiés
- `Mineur` 3 (`max-height` sur `.table-wrap` pour activer `position: sticky`) : modifierait la mise en page / le scroll interne sans demande explicite.
- `Mineur` 13 (découpage de `popup.js` et `background.js`) : l'audit recommande explicitement de ne pas faire de refactoring opportuniste.

## Fichiers modifiés ou créés

- Modifiés : `background.js`, `popup.js`, `popup.html`, `popup.css`, `manifest.json`, `docs/03-roadmap.md`
- Créé : `docs/handoffs/2026-12-19-antigravity-chrome-live-fixes.md`
- Préservé tel quel : `docs/handoffs/2026-12-19-antigravity-audit-lecture-seule.md` (non commité, présent dans le working tree)

## Vérifications exécutées

- Validation JSON de `manifest.json` (`version: "1.1.0"`, permissions minimales, icônes présentes).
- `node --check background.js` et `node --check popup.js` : OK.
- Script de tests unitaires Node temporaire (exécuté hors dépôt) validant : absence de `innerText` et de `console.log`, validation URL/`jobId` (`M5`), reprise de `storageQueue` après rejet (`C2`), sémantique `enqueueJobSave` / `enqueueJobApplyClick` / `enqueueJobConfirmed` et `trimStoredJobs` (`M3`/`M4`), guards `onMessage` (`M5`), cache d'injection et `tab.discarded` (`M1`), `attachEasyApplyClickListener` (`C1`/`M2`), scoping `extractJobFromLinkedInPage` (`C3`), `getSafeHttpsUrl`, `pruneOldDayClicks`, `isDuplicate`, et contraste WCAG de `--danger`.
- **Non exécuté** : test navigateur réel dans Chrome (`chrome://extensions`) et sur LinkedIn.

## À retester dans Chrome (`chrome://extensions`)

1. Recharger l'extension sur `chrome://extensions/` et rafraîchir les onglets LinkedIn Jobs ouverts.
2. **Détection rôle/entreprise (`C3`, `M1`, `M4`)** : en vue scindée `/jobs/search/?currentJobId=...` puis sur `/jobs/view/...`, vérifier qu'aucune offre ne récupère le titre/entreprise d'une carte voisine ni le titre de page `"25 ... jobs"`, et vérifier les allers-retours rapides entre 2 offres.
3. **Détection `incertaine` (`M2`, `M5`)** : cliquer sur *Easy Apply / Candidature simplifiée* (`simplifiée`) et sur *Apply / Postuler* (`normale`, y compris sur un intitulé contenant *"filter"*/*filtre*), vérifier le bandeau et l'apparition du statut ambre `incertaine` + type + date du clic dans `Base d'offres`. Vérifier aussi qu'un filtre de recherche ne déclenche pas de faux positif.
4. **Confirmation `envoyée` (`C1`, `M2`, `M3`, `M4`)** :
   - Sur une candidature simplifiée avec erreur de validation (ou fermeture de modale sans envoi) contenant `"applied"` / `"candidature envoyée"` dans la description : vérifier que le statut **reste `incertaine`**.
   - Sur un envoi réel complet (*Submit application* / *Envoyer la candidature* / *Envoyer ma candidature*) : vérifier le bandeau vert et le passage au badge vert `envoyée` (non rétrogradé si l'on reclique ensuite sur l'offre).
5. **UI, CRUD, calendrier, liens et multi-onglets (`M3`, `M6`, `M7`, Mineurs)** : tester ajout / modification / suppression (avec confirmation) et navigation clavier (focus restauré), clic gauche et clic molette sur les 4 liens (`ln jobs`, `ln posts`, `remotely`, `twitter`), changement de jour/mois + `Aujourd'hui`, et ouvrir deux onglets de l'extension pour vérifier la synchronisation en temps réel et la conservation du focus/scroll dans `Base d'offres`.
