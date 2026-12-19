# Passation — 2026-12-19 (Antigravity — Audit détaillé en lecture seule)

## Périmètre

Audit strictement en lecture seule de `manifest.json`, `background.js` (866 lignes), `popup.html` (94 lignes), `popup.css` (533 lignes) et `popup.js` (931 lignes), après lecture dans l'ordre de [AGENTS.md](../../AGENTS.md), [00-context.md](../00-context.md), [01-architecture.md](../01-architecture.md), [02-conventions.md](../02-conventions.md) et [2026-12-13-antigravity-uncertain-apply-status.md](2026-12-13-antigravity-uncertain-apply-status.md).

Aucun fichier de code ni branche Git n'a été modifié.

Objectifs couverts :
1. Bugs potentiels, cas limites et faux positifs sur la détection LinkedIn (rôle, entreprise, Easy Apply / Apply externe, confirmation envoyée, statuts `consultée` / `incertaine` / `envoyée`).
2. Performance (PC lent) et écritures inutiles dans `chrome.storage.local`.
3. Cohérence des données (`skills_list`, `cell_clicks`, `day_clicks`, `linkedin_jobs`) et accessibilité de base.
4. Classement par priorité (**Critique** / **Moyen** / **Mineur**) avec fichier, lignes et correction minimale recommandée.

## Ce qui a été fait

- Création de ce compte-rendu d'audit détaillé.
- Ajout d'une tâche de suivi dans [03-roadmap.md](../03-roadmap.md) pointant vers ce fichier.

## Fichiers modifiés ou créés

- Créé : `docs/handoffs/2026-12-19-antigravity-audit-lecture-seule.md`
- Modifié : `docs/03-roadmap.md` (lien vers l'audit dans `## À faire / À vérifier`)

## Vérifications exécutées

- `manifest.json` : JSON valide (`version: "1.1.0"`), icônes présentes (`icons/icon16.png`, `icons/icon48.png`, `icons/icon128.png`).
- `node --check background.js` : OK.
- `node --check popup.js` : OK.
- Contraste WCAG calculé sur les paires de couleurs principales de `popup.css`.
- **Non exécuté** : test navigateur dans Chrome (`chrome://extensions`) et sur des pages LinkedIn réelles.

---

## Constats détaillés

### Critique

#### C1. Faux positif massif sur la confirmation de candidature (`/\bapplied\b/` sur toute la fiche)
- **Fichier / lignes** : `background.js` L639-L650 (`hasConfirmationOnPage`)
- **Constat** : `.scaffold-layout__detail` et `.jobs-details__main-content` englobent toute la description de l'offre. Un clic sur *Submit* qui échoue (champ requis manquant, erreur de validation) peut tout de même passer l'offre au statut `envoyée` dans les 600–3000 ms si la description contient `"applied"` (*applied ML*, *applied experience*, *applied to…*) ou `"candidature envoyée"`.
- **Correction minimale** : supprimer le test `/\bapplied\b/` sur `detailArea` ; limiter `hasConfirmationOnPage()` aux éléments de statut/feedback dédiés (`.artdeco-inline-feedback--success`, `.jobs-s-apply`, titre de confirmation de modale) et vérifier que le `jobId` courant de la page correspond toujours à `submitUrl`.

#### C2. Chaîne `storageQueue` définitivement bloquée à la première erreur
- **Fichier / lignes** : `background.js` L12, L226-L293 (`enqueueJobSave`), L297-L347 (`enqueueJobApplyClick`), L351-L398 (`enqueueJobConfirmed`)
- **Constat** : `storageQueue = storageQueue.then(async () => { ... }); return storageQueue;` propage un éventuel rejet de `chrome.storage.local.get/set`. Un seul échec laisse `storageQueue` dans l'état rejeté et bloque silencieusement toutes les écritures `linkedin_jobs` suivantes jusqu'au redémarrage du service worker.
- **Correction minimale** : dissocier la file de la promesse retournée :
  ```js
  const task = storageQueue.then(async () => { /* ... */ });
  storageQueue = task.catch(() => {});
  return task;
  ```

#### C3. Extraction de rôle/entreprise : pollution croisée entre offres et sélecteurs trop larges
- **Fichier / lignes** : `background.js` L73-L76 (`TITLE_SELECTORS`), L87-L88 (`COMPANY_SELECTORS`), L117-L127 (`getRenderedDetailJobId`), L156-L167 (`readFromDocumentTitle`), L204-L212 (fallback de `extractJobFromLinkedInPage`)
- **Constat** :
  - `[class*="job-title"]`, `[class*="company-name"]` et `[class*="job-title"] a[href*="/jobs/view/"]` sont évalués sur `document` entier. En vue recherche scindée (`/jobs/search/?currentJobId=...`), ils peuvent lire une carte de la liste gauche au lieu du panneau de détail, faussant `isDetailSynced` et le texte extrait.
  - `.scaffold-layout__detail h2` (L76) peut capter un intertitre (`"About the job"` / `"À propos de l'offre"`).
  - Après 8 tentatives, le fallback (L205-L211) **ignore `isDetailSynced`** et exécute `readFirstText(document, TITLE_SELECTORS)` avant `cardFallback`, puis se rabat sur `document.title` (souvent `"25 Frontend jobs in France | LinkedIn"` sur une page de recherche).
- **Correction minimale** : scoper les sélecteurs génériques au panneau de détail, retirer `[class*="job-title"]` nu et `.scaffold-layout__detail h2`, prioriser `cardFallback` lorsque `!isDetailSynced`, et ne pas utiliser `document.title` sur `/jobs/search`.

#### C4. Reflows synchrones (`innerText`) à chaque clic et vérification de confirmation (PC lent)
- **Fichier / lignes** : `background.js` L569 (`detectApplyType`), L608 (`isEasyApplySubmitButton`), L633 et L643 (`hasConfirmationOnPage`)
- **Constat** : `element.innerText` force un recalcul de mise en page synchrone sur le DOM lourd de LinkedIn à **chaque clic** sur un `button`, `a` ou `[role="button"]`, et jusqu'à 3 fois (`600`, `1500`, `3000` ms) sur l'ensemble de `detailArea` après un *Submit*.
- **Correction minimale** : remplacer `innerText` par `textContent` (en testant `aria-label` d'abord quand pertinent) et limiter les nœuds inspectés.

---

### Moyen

#### M1. Ré-injections `executeScript` répétées à chaque changement d'onglet ou navigation SPA (PC lent)
- **Fichier / lignes** : `background.js` L738-L750 (`ensureEasyApplyListener`), L752-L768 (`detectExistingLinkedInTab`), L782-L784 (`tabs.onUpdated`), L805-L807 (`tabs.onActivated`)
- **Constat** : `ensureEasyApplyListener()` ré-injecte toute la fonction `attachEasyApplyClickListener` à chaque `onActivated`, `changeInfo.url` et `status === "complete"` uniquement pour retomber sur `window.__skillsManagerEasyApplyListenerAttached`. `detectExistingLinkedInTab()` injecte aussi dans tous les onglets `/jobs/*` ouverts au démarrage, même en veille (`tab.discarded`).
- **Correction minimale** : maintenir un `Set` en mémoire `listenerInjectedTabs` (nettoyé sur `loading` sans URL et `tabs.onRemoved`, tout en gardant le garde `window`) et ignorer `tab.discarded` dans `detectExistingLinkedInTab()`.

#### M2. Faux positifs / faux négatifs sur `detectApplyType()`, `isEasyApplySubmitButton()` et le bandeau
- **Fichier / lignes** : `background.js` L563-L619, L629-L637, L655-L693, L713-L732
- **Constat** :
  - `detectApplyType()` ne vérifie pas que le bouton `apply` / `postuler` appartient à la zone de l'offre (hors modale `[role="dialog"]`, messagerie, carte promo).
  - `ariaLabel.includes("filter")` / `"filtre"` et `visibleText.includes(...)` (L572-L575) bloquent par erreur une vraie offre contenant ce mot dans l'intitulé (ex. *"Water Filter Engineer"*).
  - `submitLabels` (L609-L613) n'inclut pas des variantes comme `"envoyer ma candidature"`.
  - Un toast `.artdeco-toast-item` résiduel d'une offre précédente peut confirmer l'offre suivante ; `confirmCheckTimers` n'est pas annulé si l'utilisateur change d'offre dans les 3 s (et s'arrête à 3 s si la réponse réseau est lente).
  - `showApplyBanner()` et `chrome.runtime.sendMessage()` (L675-L688, L718-L731) se déclenchent même sans `jobId` dans l'URL : le bandeau annonce une détection alors que `background.js` ignore silencieusement l'écriture (L835, L849).
- **Correction minimale** : vérifier qu'un `jobId` valide existe avant d'afficher le bandeau et d'envoyer le message ; exclure `[role="dialog"]` de `detectApplyType()` ; limiter l'exclusion `"filter"/"filtre"` aux conteneurs de filtres ; ajouter `"envoyer ma candidature"` ; vérifier dans `runCheck()` que le `jobId` courant correspond toujours à `submitUrl`.

#### M3. Écritures `chrome.storage.local` redondantes et re-rendu complet de la base d'offres
- **Fichier / lignes** : `background.js` L236-L249 (`enqueueJobSave`), L296-L348 (`enqueueJobApplyClick`), L350-L398 (`enqueueJobConfirmed`) ; `popup.js` L183-L202 (`recordApplication`), L919-L929 (`chrome.storage.onChanged`)
- **Constat** :
  - `linkedin_jobs` (jusqu'à 500 objets) est relu et réécrit en entier dès que `existingIndex !== 0` (alternance entre deux offres), sans anti-rebond sur `enqueueJobApplyClick()`, et même si l'offre est déjà `envoyée` dans `enqueueJobConfirmed()`.
  - Dans `popup.js`, `chrome.storage.onChanged` rappelle `renderJobsDbTable()` (`innerHTML = ""`) à chaque écriture `linkedin_jobs` quand la vue est ouverte, détruisant le focus et le scroll.
  - `recordApplication()` réécrit l'intégralité de `cell_clicks` et `day_clicks` (jusqu'à 180 jours) à chaque clic sur un `lien`.
- **Correction minimale** : retourner tôt dans `enqueueJobConfirmed()` si `prev.status === JOB_STATUS_SENT`, ajouter un cooldown court sur `enqueueJobApplyClick()`, étendre `REVISIT_COOLDOWN_MS` aux entrées déjà présentes quand rien ne change, et éviter un re-rendu destructif de `jobsDbTbody` lorsqu'une simple mise à jour en place suffit.

#### M4. Cohérence des données `linkedin_jobs`
- **Fichier / lignes** : `background.js` L267, L311-L335, L363-L386, L284-L285/L338-L339/L389-L390, L421
- **Constat** :
  - `enqueueJobApplyClick()` écrase `applyType`, `lastApplyClickAt`, `lastSeenAt` et remonte l'entrée en tête même quand `prev.status === "envoyée"`.
  - `enqueueJobConfirmed()` écrase `appliedAt` par `now` au lieu de conserver `prev.appliedAt || now`.
  - Si un clic ou une confirmation arrive avant la détection, `enqueueJobApplyClick()` / `enqueueJobConfirmed()` créent une entrée vide (`title: ""`, `company: ""`, `visitCount: 1`), puis `enqueueJobSave()` incrémente `visitCount` à `2` pour la même visite.
  - `completedJobByTab.set()` (L421) est appelé même si `company` est vide : la récupération de l'entreprise n'est jamais retentée sur cet onglet.
  - La troncature `list.length = MAX_STORED_JOBS` (500) peut supprimer d'anciennes offres déjà `envoyée`.
- **Correction minimale** : retourner tôt dans `enqueueJobApplyClick()` si déjà `envoyée`, préserver `prev.appliedAt || now`, ne renseigner `completedJobByTab` que lorsque `title && company`, et préserver en priorité les entrées `envoyée` lors de la purge à 500.

#### M5. Validation incomplète des URL / IDs et des messages entrants
- **Fichier / lignes** : `background.js` L28-L35 (`extractLinkedInJobId`), L105-L109 (`getCurrentPageJobId`), L305 (`applyType`), L456 (`isLinkedInJobsPage`), L823-L850 (`onMessage`) ; `popup.js` L418 (`renderJobsDbTable`)
- **Constat** :
  - `paramId` n'est pas validé par `/^\d+$/` (contrairement au regex `/jobs/view/`).
  - `parsed.pathname.startsWith("/jobs")` accepterait `/jobs-...`.
  - `onMessage` ne vérifie ni `sender.id === chrome.runtime.id` ni que `sender?.tab?.url` est une page LinkedIn Jobs, et toute valeur inconnue de `applyType` est convertie en `"normale"`.
  - Dans `popup.js`, `link.href = job.url || "#"` avec `target="_blank"` ouvre un nouvel onglet vers `popup.html#` si `job.url` est vide (et ne vérifie pas `https://`).
- **Correction minimale** : valider `/^\d+$/` sur `paramId`, tester `pathname === "/jobs" || pathname.startsWith("/jobs/")`, contrôler `sender.id` et `isLinkedInJobsPage(sender?.tab?.url)`, rejeter tout `applyType` inconnu, et ne rendre le lien actif dans `popup.js` que pour une URL `https://` valide.

#### M6. Désynchronisation multi-onglets et absence de `try/catch` sur les écritures `popup.js`
- **Fichier / lignes** : `popup.js` L726-L839 (`addSkill`, `commitEdit`, `deleteSkill`), L919-L929 (`chrome.storage.onChanged`)
- **Constat** : `chrome.storage.onChanged` n'écoute que `linkedin_jobs`. Si deux onglets de l'extension sont ouverts simultanément, les changements sur `skills_list`, `cell_clicks` ou `day_clicks` dans l'un sont écrasés par l'autre. De plus, `skills` est muté avant `await saveSkills()` sans gestion d'erreur.
- **Correction minimale** : synchroniser aussi `skills_list`, `cell_clicks` et `day_clicks` via `storage.onChanged` et encadrer les écritures `chrome.storage.local.set` par `try/catch` (sans désynchroniser mémoire et DOM en cas d'échec).

#### M7. Accessibilité : perte de focus et libellés manquants
- **Fichier / lignes** : `popup.js` L307 (`renderCalendar`), L350-L362 (`openJobsDb`, `closeJobsDb`), L421 (`renderJobsDbTable`), L554-L555 (`populateSkillCell`)
- **Constat** :
  - `openJobsDb()` et `closeJobsDb()` ne déplacent pas le focus vers la vue affichée ni vers `#open-jobs-db-btn` au retour.
  - `populateSkillCell()` vide `cellInner.innerHTML`, faisant perdre le focus clavier lors du clic sur le skill, *Supprimer* ou *Annuler*.
  - Les liens `"lien"` de `jobs-db-table` (L421) n'ont pas d'`aria-label` (tous annoncés `"lien"`), contrairement à ceux du tableau des skills.
  - Les boutons `.day-card` (L307) n'ont qu'un `title`, sans `aria-label` (date complète) ni `aria-current="date"` sur aujourd'hui.
- **Correction minimale** : déplacer/restaurer le focus lors des transitions de vue et actions, ajouter `aria-label` explicite sur les liens d'offres et les jours, et `aria-current="date"` sur la carte du jour.

---

### Mineur

1. **Contraste `--danger` légèrement sous WCAG AA (4,5:1)** — `popup.css` L16-L17 : `#dc2626` sur `#fef2f2` = **4,41:1** (et **3,95:1** sur `#fee2e2` au survol). *Correction* : foncer `--danger` vers `#b91c1c`.
2. **`outline: none` sans filet pour le mode contraste élevé (`forced-colors`)** — `popup.css` L169-L170. *Correction* : remplacer `outline: none;` par `outline: 2px solid transparent;`.
3. **En-têtes `position: sticky` inactifs** — `popup.css` L87, L245, L296, L306 : `overflow-x: auto` crée un conteneur de défilement sans `max-height`, donc `thead th` ne reste pas fixé lors du défilement vertical de la page.
4. **Sémantique HTML perfectible** — `popup.html` L11-L76 : absence de `<main>`, de `scope="col"` sur les `<th>`, d'`aria-live="polite"` sur `#calendar-month-label` et de `role="group"` / `aria-label` sur `#calendar-days`.
5. **Passage de minuit avec onglet resté ouvert** — `popup.js` L271 : dans le même mois, `renderCalendar(true)` sort tôt et ne déplace pas la classe `.today` vers le nouveau jour.
6. **Purge `day_clicks` uniquement au chargement et si `> 180` clés** — `popup.js` L162-L181, L487 : avec un usage espacé (ex. 1 jour/semaine), des entrées de plus de 180 jours peuvent subsister indéfiniment.
7. **Date affichée pour le statut `incertaine`** — `popup.js` L410 : `dateTs = job.appliedAt || job.lastSeenAt || job.firstSeenAt` ignore `job.lastApplyClickAt`.
8. **`isDuplicate()` sans `.trim()` sur les noms existants** — `popup.js` L719-L724 (contrairement à la migration `presets_seeded_v2` L460).
9. **Clic molette (`auxclick`) non comptabilisé** sur `.platform-link` — `popup.js` L854.
10. **Réécriture unique inutile de `skills_list`** lors de `presets_seeded_v2` même si `additions.length === 0` — `popup.js` L469-L472.
11. **`console.log` de debug conservés** dans `background.js` L676, L719, L840, L855.
12. **Description obsolète dans `manifest.json`** L5 (mentionne encore `"et copier"`).
13. **Taille des fichiers** : `popup.js` (931 lignes) et `background.js` (866 lignes) dépassent le repère de ~500 lignes indiqué dans [02-conventions.md](../02-conventions.md) (à prendre en compte lors d'évolutions futures, sans refactoring opportuniste).

---

## Points déjà solides

- Permissions MV3 minimales cohérentes avec [00-context.md](../00-context.md) (`storage`, `tabs`, `scripting`, `https://*.linkedin.com/*`).
- Zéro dépendance externe, aucune animation lourde ni polling dans `popup.css` / `popup.js` / `background.js`.
- Clés `chrome.storage.local` alignées avec [01-architecture.md](../01-architecture.md).
- Pagination par 50 lignes sur `Base d'offres` et nettoyage de `cell_clicks`/`day_clicks` à la suppression d'un skill.
- Présence de `role="status"` / `aria-live="polite"` sur `#status-msg` et le bandeau LinkedIn, et de `:focus-visible` sur `button`, `input` et `a`.

## Prochaines étapes / Points d'attention

1. Corriger en priorité les 4 points **Critique** (`C1`–`C4`) avant de valider `envoyée` sur LinkedIn.
2. Traiter ensuite les points **Moyen** (`M1`–`M7`) selon les besoins, puis re-tester dans Chrome (`chrome://extensions`).
