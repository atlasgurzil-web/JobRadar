const STORAGE_KEYS = {
  SKILLS: "skills_list",
  CELL_CLICKS: "cell_clicks",
  DAY_CLICKS: "day_clicks",
  PRESETS_SEEDED_V2: "presets_seeded_v2",
  LINKEDIN_JOBS: "linkedin_jobs"
};

const JOBS_DB_PAGE_SIZE = 50;
const JOBS_FILTER_LABELS = {
  all: "Toutes",
  "consultée": "Consultées",
  "envoyée": "Envoyées",
  incertaine: "Incertaines"
};
const MAX_DAY_CLICKS_DAYS = 180;
const MAX_IMPORT_FILE_BYTES = 1024 * 1024;
const MAX_DOCUMENT_LABEL_LENGTH = 60;

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric"
});
const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

const DEFAULT_SKILLS = [
  "JavaScript",
  "TypeScript",
  "Python",
  "HTML / CSS",
  "React",
  "Next.js",
  "Vue.js",
  "Angular",
  "Svelte",
  "Tailwind CSS",
  "Redux",
  "Vite",
  "Node.js",
  "Express.js",
  "NestJS",
  "REST API",
  "GraphQL",
  "SQL",
  "PostgreSQL",
  "MongoDB",
  "Prisma",
  "Git",
  "Docker",
  "CI/CD",
  "Jest",
  "Playwright",
  "AWS",
  "Linux",
  "Frontend Developer",
  "Full Stack Developer"
];

const PLATFORMS = [
  {
    label: "ln jobs",
    title: "Rechercher sur LinkedIn Jobs",
    buildUrl: (query) => `https://www.linkedin.com/jobs/search/?keywords=${query}`
  },
  {
    label: "ln posts",
    title: "Rechercher dans les posts LinkedIn",
    buildUrl: (query) => `https://www.linkedin.com/search/results/content/?keywords=${query}`
  },
  {
    label: "remotely",
    title: "Rechercher sur Remotely (We Work Remotely)",
    buildUrl: (query) => `https://weworkremotely.com/remote-jobs/search?term=${query}`
  },
  {
    label: "twitter",
    title: "Rechercher sur Twitter / X",
    buildUrl: (query) => `https://x.com/search?q=${query}`
  }
];

let skills = [];
let cellClicks = {};
let dayClicks = {};
let linkedinJobs = [];
let isJobsDbOpen = false;
let activeJobsFilter = "all";
let visibleJobsCount = JOBS_DB_PAGE_SIZE;
let editingJobDocsId = null;
let savingJobDocsId = null;
let hasPendingJobsDbRender = false;
let activeSkillId = null;
let editingId = null;
let confirmDeleteId = null;
let statusTimer = null;
let renderedCalendarMonthKey = "";
let renderedTodayKey = "";
const initialDate = new Date();
let calendarYear = initialDate.getFullYear();
let calendarMonth = initialDate.getMonth();
let selectedDayKey = toDateKey(initialDate);

const elements = {
  skillsView: document.getElementById("skills-view"),
  jobsDbView: document.getElementById("jobs-db-view"),
  exportSkillsBtn: document.getElementById("export-skills-btn"),
  importSkillsBtn: document.getElementById("import-skills-btn"),
  importSkillsInput: document.getElementById("import-skills-input"),
  openJobsDbBtn: document.getElementById("open-jobs-db-btn"),
  backToSkillsBtn: document.getElementById("back-to-skills-btn"),
  jobsDbTitle: document.getElementById("jobs-db-title"),
  jobsDbFilters: document.getElementById("jobs-db-filters"),
  jobsDbTbody: document.getElementById("jobs-db-tbody"),
  jobsDbEmpty: document.getElementById("jobs-db-empty"),
  loadMoreJobsBtn: document.getElementById("load-more-jobs-btn"),
  addForm: document.getElementById("add-form"),
  newSkillInput: document.getElementById("new-skill-input"),
  prevMonthBtn: document.getElementById("prev-month-btn"),
  nextMonthBtn: document.getElementById("next-month-btn"),
  todayBtn: document.getElementById("today-btn"),
  calendarMonthLabel: document.getElementById("calendar-month-label"),
  calendarDays: document.getElementById("calendar-days"),
  skillsTbody: document.getElementById("skills-tbody"),
  emptyState: document.getElementById("empty-state"),
  statusMsg: document.getElementById("status-msg")
};

function createSkillItem(name) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim()
  };
}

function showStatus(message, type = "info", durationMs = 3200) {
  clearTimeout(statusTimer);
  elements.statusMsg.textContent = message;
  elements.statusMsg.className = `status-msg ${type}`;
  elements.statusMsg.hidden = false;

  statusTimer = setTimeout(() => {
    elements.statusMsg.hidden = true;
  }, durationMs);
}

async function saveSkills(nextSkills = skills) {
  await chrome.storage.local.set({ [STORAGE_KEYS.SKILLS]: nextSkills });
}

function getSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function buildSkillsBackupFilename(date = new Date()) {
  return `skills-backup-${toDateKey(date)}.json`;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function extractCleanSkill(entry) {
  if (!isPlainObject(entry)) return null;
  if (typeof entry.id !== "string" || typeof entry.name !== "string") return null;
  const id = entry.id.trim();
  const name = entry.name.trim();
  if (!id || !name) return null;
  return { id, name };
}

function validateAndDedupeImportedSkills(parsed) {
  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      error: "le JSON doit être un tableau d'objets { id, name }."
    };
  }

  if (parsed.length === 0) {
    return { ok: true, items: [], fileDuplicates: 0, empty: true };
  }

  const items = [];
  const seenIds = new Set();
  const seenNames = new Set();
  let fileDuplicates = 0;

  for (let i = 0; i < parsed.length; i += 1) {
    const entry = parsed[i];
    if (!isPlainObject(entry)) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (objet { id, name } attendu).`
      };
    }

    const keys = Object.keys(entry);
    if (
      keys.length !== 2 ||
      !Object.prototype.hasOwnProperty.call(entry, "id") ||
      !Object.prototype.hasOwnProperty.call(entry, "name")
    ) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (clés strictes id et name attendues).`
      };
    }

    const clean = extractCleanSkill(entry);
    if (!clean) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (id et name doivent être des textes non vides).`
      };
    }

    const normalizedName = clean.name.toLowerCase();
    if (seenIds.has(clean.id) || seenNames.has(normalizedName)) {
      fileDuplicates += 1;
      continue;
    }

    seenIds.add(clean.id);
    seenNames.add(normalizedName);
    items.push(clean);
  }

  return { ok: true, items, fileDuplicates, empty: false };
}

function mergeSkillsLists(existingList, importedItems) {
  const existingIds = new Set();
  const existingNames = new Set();

  for (const item of existingList) {
    const clean = extractCleanSkill(item);
    if (!clean) continue;
    existingIds.add(clean.id);
    existingNames.add(clean.name.toLowerCase());
  }

  const additions = [];
  let existingDuplicates = 0;

  for (const item of importedItems) {
    const normalizedName = item.name.toLowerCase();
    if (existingIds.has(item.id) || existingNames.has(normalizedName)) {
      existingDuplicates += 1;
      continue;
    }

    existingIds.add(item.id);
    existingNames.add(normalizedName);
    additions.push(item);
  }

  return {
    merged: [...existingList, ...additions],
    addedCount: additions.length,
    existingDuplicates
  };
}

async function exportSkillsToJson() {
  try {
    const data = await chrome.storage.local.get([STORAGE_KEYS.SKILLS]);
    const source = Array.isArray(data[STORAGE_KEYS.SKILLS])
      ? data[STORAGE_KEYS.SKILLS]
      : skills;
    const cleanSkills = source.map(extractCleanSkill).filter(Boolean);
    const json = JSON.stringify(cleanSkills, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const filename = buildSkillsBackupFilename();

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const label = cleanSkills.length > 1 ? "skills exportés" : "skill exporté";
    showStatus(`${cleanSkills.length} ${label} (${filename}).`, "success", 5000);
  } catch {
    showStatus("Impossible d'exporter la liste de skills.", "error", 5000);
  }
}

async function importSkillsFromFile(file) {
  if (!file) return;
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    showStatus("Import annulé : fichier trop volumineux (max 1 Mo).", "error", 5000);
    return;
  }

  let parsed;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    showStatus("Import annulé : fichier JSON illisible ou invalide.", "error", 5000);
    return;
  }

  const validation = validateAndDedupeImportedSkills(parsed);
  if (!validation.ok) {
    showStatus(`Import annulé : ${validation.error}`, "error", 5000);
    return;
  }

  if (validation.empty) {
    showStatus("Aucun skill à importer : le fichier JSON est vide.", "info", 5000);
    return;
  }

  try {
    const data = await chrome.storage.local.get([STORAGE_KEYS.SKILLS]);
    const currentSkills = Array.isArray(data[STORAGE_KEYS.SKILLS])
      ? data[STORAGE_KEYS.SKILLS]
      : skills;
    const { merged, addedCount, existingDuplicates } = mergeSkillsLists(
      currentSkills,
      validation.items
    );
    const skippedTotal = validation.fileDuplicates + existingDuplicates;
    const dupLabel = skippedTotal > 1 ? "doublons ignorés" : "doublon ignoré";

    if (addedCount === 0) {
      showStatus(`Aucun nouveau skill importé (${skippedTotal} ${dupLabel}).`, "info", 5000);
      return;
    }

    await chrome.storage.local.set({ [STORAGE_KEYS.SKILLS]: merged });
    skills = merged;
    render();

    const addedLabel = addedCount > 1 ? "skills importés" : "skill importé";
    const dupSuffix = skippedTotal > 0 ? ` (${skippedTotal} ${dupLabel})` : "";
    showStatus(`${addedCount} ${addedLabel}${dupSuffix}.`, "success", 5000);
  } catch {
    showStatus(
      "Import annulé : impossible d'enregistrer dans le stockage local.",
      "error",
      5000
    );
  }
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCellKey(skillId, platformLabel) {
  return `${skillId}::${platformLabel}`;
}

function getCellTimestampForDay(skillId, platformLabel, dayKey) {
  const key = getCellKey(skillId, platformLabel);
  const logged = dayClicks[dayKey]?.[key];
  if (typeof logged === "number") return logged;

  const latest = cellClicks[key];
  if (typeof latest === "number" && toDateKey(new Date(latest)) === dayKey) {
    return latest;
  }
  return null;
}

function pruneOldDayClicks(now) {
  const keys = Object.keys(dayClicks);
  if (keys.length === 0) return false;

  const cutoffDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - MAX_DAY_CLICKS_DAYS
  );
  const cutoffKey = toDateKey(cutoffDate);
  let removed = false;

  for (const dayKey of keys) {
    if (dayKey < cutoffKey) {
      delete dayClicks[dayKey];
      removed = true;
    }
  }
  return removed;
}

async function recordApplication(skillId, platformLabel, dateEl) {
  const now = new Date();
  const ts = now.getTime();
  const todayKey = toDateKey(now);
  const cellKey = getCellKey(skillId, platformLabel);

  const hadPrevCell = Object.prototype.hasOwnProperty.call(cellClicks, cellKey);
  const prevCellTs = cellClicks[cellKey];
  const prevDayObj = dayClicks[todayKey];
  const hadPrevDayObj = Boolean(prevDayObj && typeof prevDayObj === "object");
  const hadPrevDayCell =
    hadPrevDayObj && Object.prototype.hasOwnProperty.call(prevDayObj, cellKey);
  const prevDayCellTs = hadPrevDayObj ? prevDayObj[cellKey] : undefined;
  const prevDateText = dateEl.textContent;
  const prevDateTitle = dateEl.getAttribute("title");

  cellClicks[cellKey] = ts;
  if (!hadPrevDayObj) {
    dayClicks[todayKey] = {};
  }
  dayClicks[todayKey][cellKey] = ts;

  dateEl.textContent = formatRelativeWithTime(ts, now);
  dateEl.title = `Dernière candidature : ${now.toLocaleString("fr-FR")}`;

  try {
    await chrome.storage.local.set({
      [STORAGE_KEYS.CELL_CLICKS]: cellClicks,
      [STORAGE_KEYS.DAY_CLICKS]: dayClicks
    });
  } catch {
    if (hadPrevCell) {
      cellClicks[cellKey] = prevCellTs;
    } else {
      delete cellClicks[cellKey];
    }
    if (!hadPrevDayObj) {
      delete dayClicks[todayKey];
    } else if (hadPrevDayCell) {
      dayClicks[todayKey][cellKey] = prevDayCellTs;
    } else {
      delete dayClicks[todayKey][cellKey];
    }
    dateEl.textContent = prevDateText;
    if (prevDateTitle !== null) {
      dateEl.setAttribute("title", prevDateTitle);
    } else {
      dateEl.removeAttribute("title");
    }
    showStatus("Impossible d'enregistrer le clic.", "error");
    return;
  }

  if (selectedDayKey !== todayKey) {
    const targetMonthKey = `${now.getFullYear()}-${now.getMonth()}`;
    calendarYear = now.getFullYear();
    calendarMonth = now.getMonth();
    selectedDayKey = todayKey;

    if (renderedCalendarMonthKey !== targetMonthKey || renderedTodayKey !== todayKey) {
      renderCalendar(true);
    } else {
      syncCalendarSelection(true);
    }
    updateAllPlatformDates();
  }
}

function formatTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function formatRelativeWithTime(timestampMs, now = new Date()) {
  const target = new Date(timestampMs);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  );
  const diffDays = Math.round((todayMidnight - targetMidnight) / 86400000);
  const timeStr = formatTime(target);

  if (diffDays === 0) return `Auj. ${timeStr}`;
  if (diffDays === 1) return `Hier ${timeStr}`;
  if (diffDays > 1) return `Il y a ${diffDays}j ${timeStr}`;
  return `${String(target.getDate()).padStart(2, "0")}/${String(target.getMonth() + 1).padStart(2, "0")} ${timeStr}`;
}

function syncCalendarSelection(scrollToToday = false) {
  let todayCard = null;
  for (const card of elements.calendarDays.children) {
    const isSelected = card.dataset.dateKey === selectedDayKey;
    card.classList.toggle("selected", isSelected);
    card.setAttribute("aria-pressed", String(isSelected));
    if (card.classList.contains("today")) {
      todayCard = card;
    }
  }

  if (scrollToToday && todayCard) {
    requestAnimationFrame(() => {
      const container = elements.calendarDays;
      const targetLeft =
        todayCard.offsetLeft - (container.clientWidth - todayCard.offsetWidth) / 2;
      container.scrollLeft = Math.max(0, targetLeft);
    });
  }
}

function selectDay(dateKey) {
  if (selectedDayKey === dateKey) return;
  selectedDayKey = dateKey;
  syncCalendarSelection(false);
  updateAllPlatformDates();
}

function renderCalendar(scrollToToday = true) {
  const now = new Date();
  const todayKey = toDateKey(now);
  const monthKey = `${calendarYear}-${calendarMonth}`;
  if (
    renderedCalendarMonthKey === monthKey &&
    renderedTodayKey === todayKey &&
    elements.calendarDays.children.length > 0
  ) {
    syncCalendarSelection(scrollToToday);
    return;
  }

  const isCurrentMonth =
    calendarYear === now.getFullYear() && calendarMonth === now.getMonth();
  const todayDay = now.getDate();
  const monthDate = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

  renderedCalendarMonthKey = monthKey;
  renderedTodayKey = todayKey;
  elements.calendarMonthLabel.textContent = MONTH_YEAR_FORMATTER.format(monthDate);
  elements.calendarDays.innerHTML = "";

  const fragment = document.createDocumentFragment();
  let todayCard = null;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(calendarYear, calendarMonth, day);
    const dateKey = toDateKey(date);
    const weekday = WEEKDAY_FORMATTER.format(date).replace(".", "");
    const fullDateLabel = FULL_DATE_FORMATTER.format(date);

    const card = document.createElement("button");
    card.type = "button";
    card.className = "day-card";
    card.dataset.dateKey = dateKey;
    if (isCurrentMonth && day === todayDay) {
      card.classList.add("today");
      card.setAttribute("aria-current", "date");
      todayCard = card;
    }
    if (selectedDayKey === dateKey) {
      card.classList.add("selected");
    }
    card.setAttribute("aria-pressed", String(selectedDayKey === dateKey));
    card.setAttribute("aria-label", fullDateLabel);
    card.title = fullDateLabel;

    const titleEl = document.createElement("span");
    titleEl.className = "day-title";
    titleEl.textContent = `${weekday} ${day}`;

    card.appendChild(titleEl);
    fragment.appendChild(card);
  }

  elements.calendarDays.appendChild(fragment);

  if (scrollToToday && todayCard) {
    requestAnimationFrame(() => {
      const container = elements.calendarDays;
      const targetLeft =
        todayCard.offsetLeft - (container.clientWidth - todayCard.offsetWidth) / 2;
      container.scrollLeft = Math.max(0, targetLeft);
    });
  }
}

function changeMonth(delta) {
  const next = new Date(calendarYear, calendarMonth + delta, 1);
  calendarYear = next.getFullYear();
  calendarMonth = next.getMonth();
  renderCalendar(true);
}

function goToToday() {
  const now = new Date();
  calendarYear = now.getFullYear();
  calendarMonth = now.getMonth();
  selectedDayKey = toDateKey(now);
  renderedCalendarMonthKey = "";
  renderCalendar(true);
  updateAllPlatformDates();
}

function updateJobsDbButton() {
  elements.openJobsDbBtn.textContent = `Base d'offres (${linkedinJobs.length})`;
}

function updateJobsFilterButtons(counts) {
  for (const btn of elements.jobsDbFilters.children) {
    const filter = btn.dataset.filter;
    if (!Object.prototype.hasOwnProperty.call(JOBS_FILTER_LABELS, filter)) continue;
    const isSelected = activeJobsFilter === filter;
    const nextText = `${JOBS_FILTER_LABELS[filter]} (${counts[filter] ?? 0})`;
    if (btn.textContent !== nextText) {
      btn.textContent = nextText;
    }
    const nextPressed = String(isSelected);
    if (btn.getAttribute("aria-pressed") !== nextPressed) {
      btn.setAttribute("aria-pressed", nextPressed);
    }
    btn.classList.toggle("active", isSelected);
  }
}

function setJobsFilter(filter) {
  if (!Object.prototype.hasOwnProperty.call(JOBS_FILTER_LABELS, filter)) return;
  if (activeJobsFilter === filter) return;
  activeJobsFilter = filter;
  visibleJobsCount = JOBS_DB_PAGE_SIZE;
  renderJobsDbTable();
}

function openJobsDb() {
  activeJobsFilter = "all";
  visibleJobsCount = JOBS_DB_PAGE_SIZE;
  isJobsDbOpen = true;
  elements.skillsView.hidden = true;
  elements.jobsDbView.hidden = false;
  renderJobsDbTable(false);
  elements.backToSkillsBtn.focus();
}

function normalizeDocumentLabel(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_DOCUMENT_LABEL_LENGTH);
}

function populateJobDocsCell(docsTd, job) {
  docsTd.innerHTML = "";

  if (!job.jobId) {
    docsTd.textContent = "—";
    return;
  }

  if (editingJobDocsId === job.jobId) {
    const isSaving = savingJobDocsId === job.jobId;
    const editor = document.createElement("div");
    editor.className = "jobs-docs-edit";

    const cvInput = document.createElement("input");
    cvInput.type = "text";
    cvInput.className = "jobs-docs-input";
    cvInput.dataset.field = "cv";
    cvInput.value = job.cvLabel || "";
    cvInput.placeholder = "CV (label court)";
    cvInput.maxLength = MAX_DOCUMENT_LABEL_LENGTH;
    cvInput.setAttribute("aria-label", "Nom ou label du CV");
    cvInput.disabled = isSaving;

    const coverInput = document.createElement("input");
    coverInput.type = "text";
    coverInput.className = "jobs-docs-input";
    coverInput.dataset.field = "cover";
    coverInput.value = job.coverLetterLabel || "";
    coverInput.placeholder = "Lettre (label court)";
    coverInput.maxLength = MAX_DOCUMENT_LABEL_LENGTH;
    coverInput.setAttribute("aria-label", "Nom ou label de la lettre");
    coverInput.disabled = isSaving;

    const actions = document.createElement("div");
    actions.className = "jobs-docs-actions";

    const saveBtn = createActionButton("✓", "Enregistrer", "icon-btn confirm", "save-docs");
    saveBtn.disabled = isSaving;
    const cancelBtn = createActionButton("✕", "Annuler", "icon-btn", "cancel-docs");
    cancelBtn.disabled = isSaving;

    actions.append(saveBtn, cancelBtn);
    editor.append(cvInput, coverInput, actions);
    docsTd.appendChild(editor);

    if (!isSaving) {
      requestAnimationFrame(() => {
        cvInput.focus();
        cvInput.select();
      });
    }
    return;
  }

  const cvLabel = normalizeDocumentLabel(job.cvLabel);
  const coverLabel = normalizeDocumentLabel(job.coverLetterLabel);
  const triggerBtn = document.createElement("button");
  triggerBtn.type = "button";
  triggerBtn.className = "jobs-docs-trigger";
  triggerBtn.dataset.action = "edit-docs";

  if (!cvLabel && !coverLabel) {
    triggerBtn.classList.add("jobs-docs-add");
    triggerBtn.textContent = "Ajouter";
    triggerBtn.title = "Ajouter un label CV ou lettre";
    triggerBtn.setAttribute("aria-label", "Ajouter des documents pour cette offre");
  } else {
    const summaryParts = [];
    if (cvLabel) {
      const cvLine = document.createElement("span");
      cvLine.className = "jobs-docs-line";
      const cvText = `CV : ${cvLabel}`;
      cvLine.textContent = cvText;
      triggerBtn.appendChild(cvLine);
      summaryParts.push(cvText);
    }
    if (coverLabel) {
      const coverLine = document.createElement("span");
      coverLine.className = "jobs-docs-line";
      const coverText = `LM : ${coverLabel}`;
      coverLine.textContent = coverText;
      triggerBtn.appendChild(coverLine);
      summaryParts.push(coverText);
    }
    const summary = summaryParts.join(" | ");
    triggerBtn.title = `${summary} (cliquer pour modifier)`;
    triggerBtn.setAttribute("aria-label", `Modifier les documents (${summary})`);
  }

  docsTd.appendChild(triggerBtn);
}

function updateJobDocsCells(jobIds) {
  const uniqueIds = new Set(jobIds.filter(Boolean));
  for (const jobId of uniqueIds) {
    const tr = elements.jobsDbTbody.querySelector(
      `tr[data-job-id="${CSS.escape(jobId)}"]`
    );
    const job = linkedinJobs.find((item) => item.jobId === jobId);
    const docsTd = tr?.querySelector(".jobs-db-docs-cell");
    if (!job || !docsTd) continue;
    populateJobDocsCell(docsTd, job);
  }
}

function startEditJobDocs(jobId) {
  if (savingJobDocsId) return;
  const prevId = editingJobDocsId;
  editingJobDocsId = jobId;
  updateJobDocsCells([prevId, jobId]);
}

function cancelEditJobDocs() {
  if (savingJobDocsId) return;
  const prevId = editingJobDocsId;
  editingJobDocsId = null;
  if (hasPendingJobsDbRender) {
    hasPendingJobsDbRender = false;
    renderJobsDbTable();
  } else {
    updateJobDocsCells([prevId]);
  }
}

function setJobDocsEditorDisabled(tr, disabled) {
  for (const el of tr.querySelectorAll(".jobs-docs-input, .jobs-docs-actions button")) {
    el.disabled = disabled;
  }
}

async function saveJobDocs(jobId, tr) {
  if (savingJobDocsId) return;

  const cvInput = tr.querySelector('input[data-field="cv"]');
  const coverInput = tr.querySelector('input[data-field="cover"]');
  const cvLabel = normalizeDocumentLabel(cvInput?.value || "");
  const coverLetterLabel = normalizeDocumentLabel(coverInput?.value || "");

  savingJobDocsId = jobId;
  setJobDocsEditorDisabled(tr, true);

  let response;
  try {
    response = await chrome.runtime.sendMessage({
      type: "UPDATE_JOB_DOCUMENTS",
      jobId,
      cvLabel,
      coverLetterLabel
    });
  } catch {
    response = { ok: false, error: "Impossible de contacter l'extension." };
  } finally {
    savingJobDocsId = null;
  }

  if (!response?.ok) {
    if (tr.isConnected) {
      setJobDocsEditorDisabled(tr, false);
    }
    showStatus(
      response?.error || "Impossible d'enregistrer les documents.",
      "error"
    );
    return;
  }

  const targetJob = linkedinJobs.find((item) => item.jobId === jobId);
  if (targetJob) {
    if (response.cvLabel) {
      targetJob.cvLabel = response.cvLabel;
    } else {
      delete targetJob.cvLabel;
    }
    if (response.coverLetterLabel) {
      targetJob.coverLetterLabel = response.coverLetterLabel;
    } else {
      delete targetJob.coverLetterLabel;
    }
  }

  if (editingJobDocsId === jobId) {
    editingJobDocsId = null;
  }

  if (isJobsDbOpen) {
    if (hasPendingJobsDbRender) {
      hasPendingJobsDbRender = false;
      renderJobsDbTable();
    } else {
      updateJobDocsCells([jobId]);
    }
  }

  if (response.unchanged) {
    showStatus("Aucun changement.", "info");
  } else if (!response.cvLabel && !response.coverLetterLabel) {
    showStatus("Labels de documents supprimés.", "info");
  } else {
    showStatus("Documents enregistrés.", "success");
  }
}

function closeJobsDb() {
  isJobsDbOpen = false;
  editingJobDocsId = null;
  hasPendingJobsDbRender = false;
  elements.jobsDbView.hidden = true;
  elements.skillsView.hidden = false;
  elements.openJobsDbBtn.focus();
}

function showMoreJobs() {
  visibleJobsCount += JOBS_DB_PAGE_SIZE;
  renderJobsDbTable(true);
}

function createJobsDbRow(job, now) {
  const tr = document.createElement("tr");
  if (job.jobId) {
    tr.dataset.jobId = String(job.jobId);
  }

  const titleTd = document.createElement("td");
  titleTd.className = "jobs-db-title";

  const companyTd = document.createElement("td");
  const typeTd = document.createElement("td");
  typeTd.className = "jobs-db-muted";

  const statusTd = document.createElement("td");
  const statusBadge = document.createElement("span");
  statusBadge.className = "jobs-status-badge";
  statusTd.appendChild(statusBadge);

  const docsTd = document.createElement("td");
  docsTd.className = "jobs-db-docs-cell";

  const dateTd = document.createElement("td");
  dateTd.className = "jobs-db-muted";

  const linkTd = document.createElement("td");

  tr.append(titleTd, companyTd, typeTd, statusTd, docsTd, dateTd, linkTd);
  updateJobsDbRow(tr, job, now);
  return tr;
}

function updateJobsDbRow(tr, job, now) {
  const [titleTd, companyTd, typeTd, statusTd, docsTd, dateTd, linkTd] = tr.children;
  const titleText = job.title || "(Titre non trouvé)";
  titleTd.textContent = titleText;
  companyTd.textContent = job.company || "—";
  typeTd.textContent = job.applyType || "—";

  const statusValue = job.status || "consultée";
  const statusBadge = statusTd.firstElementChild;
  if (statusBadge) {
    statusBadge.className = "jobs-status-badge";
    if (statusValue === "incertaine") {
      statusBadge.classList.add("jobs-status-badge--uncertain");
    } else if (statusValue === "envoyée") {
      statusBadge.classList.add("jobs-status-badge--sent");
    }
    statusBadge.textContent = statusValue;
  }

  populateJobDocsCell(docsTd, job);

  const dateTs = job.appliedAt || job.lastApplyClickAt || job.lastSeenAt || job.firstSeenAt;
  dateTd.textContent = dateTs ? formatRelativeWithTime(dateTs, now) : "—";

  const safeUrl = getSafeHttpsUrl(job.url);
  const existingChild = linkTd.firstElementChild;
  if (safeUrl) {
    const ariaLabel = `Ouvrir l'offre ${job.title || "LinkedIn"}`;
    if (existingChild?.tagName === "A") {
      existingChild.href = safeUrl;
      existingChild.title = safeUrl;
      existingChild.setAttribute("aria-label", ariaLabel);
    } else {
      linkTd.innerHTML = "";
      const link = document.createElement("a");
      link.className = "platform-link";
      link.href = safeUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "lien";
      link.title = safeUrl;
      link.setAttribute("aria-label", ariaLabel);
      linkTd.appendChild(link);
    }
  } else if (existingChild?.tagName !== "SPAN") {
    linkTd.innerHTML = "";
    const missing = document.createElement("span");
    missing.className = "jobs-db-muted";
    missing.setAttribute("aria-label", "Lien indisponible");
    missing.textContent = "—";
    linkTd.appendChild(missing);
  }
}

function renderJobsDbTable(preserveDom = false) {
  const counts = {
    all: linkedinJobs.length,
    "consultée": 0,
    "envoyée": 0,
    incertaine: 0
  };
  const visibleJobs = [];
  let filteredTotal = 0;

  for (const job of linkedinJobs) {
    const status = job.status || "consultée";
    if (Object.prototype.hasOwnProperty.call(counts, status)) {
      counts[status] += 1;
    }
    if (activeJobsFilter === "all" || status === activeJobsFilter) {
      if (visibleJobs.length < visibleJobsCount) {
        visibleJobs.push(job);
      }
      filteredTotal += 1;
    }
  }

  updateJobsFilterButtons(counts);

  elements.jobsDbTitle.textContent =
    activeJobsFilter === "all"
      ? `Base d'offres LinkedIn (${linkedinJobs.length})`
      : `Base d'offres LinkedIn (${filteredTotal} / ${linkedinJobs.length})`;

  if (filteredTotal === 0) {
    elements.jobsDbTbody.innerHTML = "";
    elements.jobsDbEmpty.textContent =
      linkedinJobs.length === 0
        ? "Aucune offre LinkedIn enregistrée pour le moment."
        : `Aucune offre avec le statut « ${activeJobsFilter} ».`;
    elements.jobsDbEmpty.hidden = false;
    elements.loadMoreJobsBtn.hidden = true;
    return;
  }

  elements.jobsDbEmpty.hidden = true;
  const now = new Date();

  if (preserveDom && elements.jobsDbTbody.children.length > 0) {
    const focusedJobId =
      document.activeElement?.closest?.("#jobs-db-tbody tr[data-job-id]")?.dataset.jobId ||
      null;
    const existingRowsById = new Map();
    for (const row of elements.jobsDbTbody.children) {
      if (row.dataset.jobId) {
        existingRowsById.set(row.dataset.jobId, row);
      }
    }

    const retainedRows = new Set();
    for (let index = 0; index < visibleJobs.length; index += 1) {
      const job = visibleJobs[index];
      const key = job.jobId ? String(job.jobId) : "";
      let row = key ? existingRowsById.get(key) : null;
      if (row && !retainedRows.has(row)) {
        updateJobsDbRow(row, job, now);
      } else {
        row = createJobsDbRow(job, now);
      }
      retainedRows.add(row);

      const currentAtIndex = elements.jobsDbTbody.children[index];
      if (currentAtIndex !== row) {
        elements.jobsDbTbody.insertBefore(row, currentAtIndex || null);
      }
    }

    while (elements.jobsDbTbody.children.length > visibleJobs.length) {
      elements.jobsDbTbody.lastElementChild.remove();
    }

    if (focusedJobId && document.activeElement === document.body) {
      const focusedRow = elements.jobsDbTbody.querySelector(
        `tr[data-job-id="${CSS.escape(focusedJobId)}"]`
      );
      focusedRow?.querySelector(".platform-link")?.focus();
    }
  } else {
    elements.jobsDbTbody.innerHTML = "";
    const fragment = document.createDocumentFragment();
    for (const job of visibleJobs) {
      fragment.appendChild(createJobsDbRow(job, now));
    }
    elements.jobsDbTbody.appendChild(fragment);
  }

  const remaining = filteredTotal - visibleJobs.length;
  if (remaining > 0) {
    elements.loadMoreJobsBtn.textContent = `Afficher plus (${remaining} restantes)`;
    elements.loadMoreJobsBtn.hidden = false;
  } else {
    elements.loadMoreJobsBtn.hidden = true;
  }
}

async function loadState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.SKILLS,
    STORAGE_KEYS.CELL_CLICKS,
    STORAGE_KEYS.DAY_CLICKS,
    STORAGE_KEYS.PRESETS_SEEDED_V2,
    STORAGE_KEYS.LINKEDIN_JOBS
  ]);

  if (Array.isArray(data[STORAGE_KEYS.SKILLS])) {
    skills = data[STORAGE_KEYS.SKILLS];
  } else {
    skills = DEFAULT_SKILLS.map((name) => createSkillItem(name));
    try {
      await chrome.storage.local.set({
        [STORAGE_KEYS.SKILLS]: skills,
        [STORAGE_KEYS.PRESETS_SEEDED_V2]: true
      });
    } catch {
      showStatus("Impossible d'initialiser le stockage local.", "error");
    }
  }

  if (!data[STORAGE_KEYS.PRESETS_SEEDED_V2]) {
    const existingNames = new Set(skills.map((s) => s.name.trim().toLowerCase()));
    const additions = DEFAULT_SKILLS.filter(
      (name) => !existingNames.has(name.toLowerCase())
    ).map((name) => createSkillItem(name));

    const payload = { [STORAGE_KEYS.PRESETS_SEEDED_V2]: true };
    if (additions.length > 0) {
      skills = [...skills, ...additions];
      payload[STORAGE_KEYS.SKILLS] = skills;
    }

    try {
      await chrome.storage.local.set(payload);
    } catch {
      showStatus("Impossible de mettre à jour les skills par défaut.", "error");
    }
  }

  if (
    data[STORAGE_KEYS.CELL_CLICKS] &&
    typeof data[STORAGE_KEYS.CELL_CLICKS] === "object"
  ) {
    cellClicks = data[STORAGE_KEYS.CELL_CLICKS];
  }

  if (
    data[STORAGE_KEYS.DAY_CLICKS] &&
    typeof data[STORAGE_KEYS.DAY_CLICKS] === "object"
  ) {
    dayClicks = data[STORAGE_KEYS.DAY_CLICKS];
    if (pruneOldDayClicks(new Date())) {
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.DAY_CLICKS]: dayClicks });
      } catch {
        // Ignore non-blocking cleanup write error
      }
    }
  }

  if (Array.isArray(data[STORAGE_KEYS.LINKEDIN_JOBS])) {
    linkedinJobs = data[STORAGE_KEYS.LINKEDIN_JOBS];
  }

  updateJobsDbButton();
  renderCalendar(true);
  render();
}

function createActionButton(symbolOrLabel, title, className, action, isText = false) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = symbolOrLabel;
  btn.dataset.action = action;
  if (!isText) {
    btn.title = title;
    btn.setAttribute("aria-label", title);
  }
  return btn;
}

function applyDateText(dateEl, lastTs, now) {
  if (typeof lastTs === "number") {
    dateEl.textContent = formatRelativeWithTime(lastTs, now);
    dateEl.title = `Dernière candidature : ${new Date(lastTs).toLocaleString("fr-FR")}`;
  } else {
    dateEl.textContent = "—";
    dateEl.removeAttribute("title");
  }
}

function createPlatformCell(platform, encodedSkill, skill, now, todayKey) {
  const td = document.createElement("td");
  const lastTs =
    selectedDayKey === todayKey
      ? cellClicks[getCellKey(skill.id, platform.label)]
      : getCellTimestampForDay(skill.id, platform.label, selectedDayKey);

  const wrapper = document.createElement("div");
  wrapper.className = "platform-cell-inner";

  const link = document.createElement("a");
  link.className = "platform-link";
  link.href = platform.buildUrl(encodedSkill);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "lien";
  link.title = `${platform.title} : ${skill.name}`;
  link.dataset.platform = platform.label;
  link.setAttribute("aria-label", `${platform.label} - ${skill.name}`);

  const dateEl = document.createElement("span");
  dateEl.className = "cell-last-date";
  dateEl.dataset.platform = platform.label;
  applyDateText(dateEl, lastTs, now);

  wrapper.append(link, dateEl);
  td.appendChild(wrapper);
  return td;
}

function populateSkillCell(cellInner, skill, editDraft = null) {
  cellInner.innerHTML = "";

  if (editingId === skill.id) {
    const editRow = document.createElement("div");
    editRow.className = "skill-edit-row";

    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "skill-edit-input";
    editInput.value = editDraft ? editDraft.value : skill.name;
    editInput.maxLength = 80;
    editInput.setAttribute("aria-label", "Modifier le skill");

    const actions = document.createElement("div");
    actions.className = "skill-actions";

    const saveBtn = createActionButton("✓", "Enregistrer", "icon-btn confirm", "save-edit");
    const cancelBtn = createActionButton("✕", "Annuler", "icon-btn", "cancel-edit");

    actions.append(saveBtn, cancelBtn);
    editRow.append(editInput, actions);
    cellInner.appendChild(editRow);

    requestAnimationFrame(() => {
      editInput.focus();
      if (editDraft && editDraft.selectionStart !== null) {
        editInput.setSelectionRange(editDraft.selectionStart, editDraft.selectionEnd);
      } else {
        editInput.select();
      }
    });
    return;
  }

  const nameBtn = document.createElement("button");
  nameBtn.type = "button";
  nameBtn.className = `skill-name-btn${activeSkillId === skill.id ? " active" : ""}`;
  nameBtn.textContent = skill.name;
  nameBtn.title = `${skill.name} (cliquer pour modifier ou supprimer)`;
  nameBtn.dataset.action = "toggle";
  nameBtn.setAttribute("aria-expanded", String(activeSkillId === skill.id));

  cellInner.appendChild(nameBtn);

  if (activeSkillId !== skill.id) return;

  const actions = document.createElement("div");
  actions.className = "skill-actions";

  if (confirmDeleteId === skill.id) {
    const warnText = document.createElement("span");
    warnText.className = "confirm-delete-text";
    warnText.textContent = "Supprimer ?";

    const confirmBtn = createActionButton(
      "Confirmer",
      "Confirmer",
      "btn-action btn-action-confirm-danger",
      "confirm-delete",
      true
    );
    const cancelBtn = createActionButton("Annuler", "Annuler", "btn-action", "cancel-delete", true);

    actions.append(warnText, confirmBtn, cancelBtn);
  } else {
    const editBtn = createActionButton("Modifier", "Modifier", "btn-action", "edit", true);
    const deleteBtn = createActionButton(
      "Supprimer",
      "Supprimer",
      "btn-action btn-action-danger",
      "delete",
      true
    );

    actions.append(editBtn, deleteBtn);
  }

  cellInner.appendChild(actions);
}

function createSkillRow(skill, now, todayKey, editDraft = null) {
  const tr = document.createElement("tr");
  tr.dataset.id = skill.id;

  const skillCell = document.createElement("td");
  const cellInner = document.createElement("div");
  cellInner.className = "skill-cell-inner";
  populateSkillCell(cellInner, skill, editingId === skill.id ? editDraft : null);
  skillCell.appendChild(cellInner);
  tr.appendChild(skillCell);

  const encodedSkill = encodeURIComponent(skill.name);
  for (const platform of PLATFORMS) {
    tr.appendChild(createPlatformCell(platform, encodedSkill, skill, now, todayKey));
  }

  return tr;
}

function updateSkillRows(ids, refreshPlatformLinks = false, focusTarget = null) {
  const uniqueIds = new Set(ids.filter(Boolean));
  if (uniqueIds.size === 0) return;

  for (const id of uniqueIds) {
    const tr = elements.skillsTbody.querySelector(`tr[data-id="${CSS.escape(id)}"]`);
    const skill = skills.find((s) => s.id === id);
    if (!tr || !skill) continue;

    const cellInner = tr.querySelector(".skill-cell-inner");
    if (cellInner) {
      populateSkillCell(cellInner, skill);
      if (focusTarget && focusTarget.id === id) {
        const elToFocus = cellInner.querySelector(
          `button[data-action="${focusTarget.action}"]`
        );
        elToFocus?.focus();
      }
    }

    if (refreshPlatformLinks) {
      const encodedSkill = encodeURIComponent(skill.name);
      for (const link of tr.querySelectorAll(".platform-link")) {
        const platform = PLATFORMS.find((p) => p.label === link.dataset.platform);
        if (!platform) continue;
        link.href = platform.buildUrl(encodedSkill);
        link.title = `${platform.title} : ${skill.name}`;
        link.setAttribute("aria-label", `${platform.label} - ${skill.name}`);
      }
    }
  }
}

function updateAllPlatformDates() {
  const now = new Date();
  const todayKey = toDateKey(now);
  const isToday = selectedDayKey === todayKey;

  for (const tr of elements.skillsTbody.children) {
    const skillId = tr.dataset.id;
    if (!skillId) continue;

    for (const dateEl of tr.querySelectorAll(".cell-last-date")) {
      const platformLabel = dateEl.dataset.platform;
      if (!platformLabel) continue;
      const lastTs = isToday
        ? cellClicks[getCellKey(skillId, platformLabel)]
        : getCellTimestampForDay(skillId, platformLabel, selectedDayKey);
      applyDateText(dateEl, lastTs, now);
    }
  }
}

function render(editDraft = null) {
  elements.skillsTbody.innerHTML = "";

  if (skills.length === 0) {
    elements.emptyState.hidden = false;
    elements.emptyState.textContent = "Aucun skill enregistré. Ajoutez-en un ci-dessus.";
    return;
  }

  elements.emptyState.hidden = true;

  const now = new Date();
  const todayKey = toDateKey(now);
  const fragment = document.createDocumentFragment();

  for (const skill of skills) {
    fragment.appendChild(createSkillRow(skill, now, todayKey, editDraft));
  }

  elements.skillsTbody.appendChild(fragment);
}

function isDuplicate(name, excludeId = null) {
  const normalized = name.trim().toLowerCase();
  return skills.some(
    (skill) => skill.id !== excludeId && skill.name.trim().toLowerCase() === normalized
  );
}

async function addSkill(rawName) {
  const trimmed = rawName.trim();
  if (!trimmed) {
    showStatus("Veuillez saisir un nom de skill.", "error");
    return;
  }
  if (isDuplicate(trimmed)) {
    showStatus(`"${trimmed}" existe déjà.`, "error");
    return;
  }

  const nextSkills = [createSkillItem(trimmed), ...skills];
  try {
    await saveSkills(nextSkills);
  } catch {
    showStatus("Impossible d'ajouter le skill.", "error");
    return;
  }

  skills = nextSkills;
  elements.newSkillInput.value = "";
  render();
  showStatus(`"${trimmed}" ajouté.`, "success");
}

function toggleSkillMenu(id) {
  const affected = [activeSkillId, editingId, id];
  activeSkillId = activeSkillId === id ? null : id;
  confirmDeleteId = null;
  editingId = null;
  updateSkillRows(affected, false, { id, action: "toggle" });
}

function startEdit(id) {
  const affected = [activeSkillId, editingId, id];
  editingId = id;
  activeSkillId = null;
  confirmDeleteId = null;
  updateSkillRows(affected);
}

function cancelEdit() {
  const previousEditingId = editingId;
  editingId = null;
  updateSkillRows(
    [previousEditingId],
    false,
    previousEditingId ? { id: previousEditingId, action: "toggle" } : null
  );
}

function requestDelete(id) {
  confirmDeleteId = id;
  updateSkillRows([id], false, { id, action: "cancel-delete" });
}

function cancelDelete() {
  const previousConfirmId = confirmDeleteId;
  confirmDeleteId = null;
  updateSkillRows(
    [previousConfirmId],
    false,
    previousConfirmId ? { id: previousConfirmId, action: "delete" } : null
  );
}

async function commitEdit(id, rawValue) {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    showStatus("Le nom du skill ne peut pas être vide.", "error");
    return;
  }
  if (isDuplicate(trimmed, id)) {
    showStatus(`"${trimmed}" existe déjà.`, "error");
    return;
  }

  const targetIndex = skills.findIndex((s) => s.id === id);
  if (targetIndex !== -1) {
    const nextSkills = skills.map((s, idx) =>
      idx === targetIndex ? { ...s, name: trimmed } : s
    );
    try {
      await saveSkills(nextSkills);
    } catch {
      showStatus("Impossible de modifier le skill.", "error");
      return;
    }
    skills = nextSkills;
    showStatus("Skill modifié.", "success");
  }
  editingId = null;
  updateSkillRows([id], true, { id, action: "toggle" });
}

async function deleteSkill(id) {
  const removedIndex = skills.findIndex((s) => s.id === id);
  const removed = removedIndex !== -1 ? skills[removedIndex] : null;
  const nextSkills = skills.filter((s) => s.id !== id);

  const prefix = `${id}::`;
  let cleanedClicks = false;
  const nextCellClicks = {};
  for (const [key, value] of Object.entries(cellClicks)) {
    if (key.startsWith(prefix)) {
      cleanedClicks = true;
    } else {
      nextCellClicks[key] = value;
    }
  }

  const nextDayClicks = {};
  for (const [dayKey, dayMap] of Object.entries(dayClicks)) {
    if (!dayMap || typeof dayMap !== "object") continue;
    const filteredDayMap = {};
    let dayModified = false;
    for (const [key, value] of Object.entries(dayMap)) {
      if (key.startsWith(prefix)) {
        cleanedClicks = true;
        dayModified = true;
      } else {
        filteredDayMap[key] = value;
      }
    }
    if (Object.keys(filteredDayMap).length > 0) {
      nextDayClicks[dayKey] = dayModified ? filteredDayMap : dayMap;
    } else if (dayModified) {
      cleanedClicks = true;
    }
  }

  try {
    if (cleanedClicks) {
      await chrome.storage.local.set({
        [STORAGE_KEYS.SKILLS]: nextSkills,
        [STORAGE_KEYS.CELL_CLICKS]: nextCellClicks,
        [STORAGE_KEYS.DAY_CLICKS]: nextDayClicks
      });
    } else {
      await saveSkills(nextSkills);
    }
  } catch {
    showStatus("Impossible de supprimer le skill.", "error");
    return;
  }

  skills = nextSkills;
  if (cleanedClicks) {
    cellClicks = nextCellClicks;
    dayClicks = nextDayClicks;
  }
  if (activeSkillId === id) activeSkillId = null;
  if (editingId === id) editingId = null;
  if (confirmDeleteId === id) confirmDeleteId = null;

  render();

  const nextFocusSkill = skills[Math.min(removedIndex, skills.length - 1)];
  if (nextFocusSkill) {
    const nextBtn = elements.skillsTbody.querySelector(
      `tr[data-id="${CSS.escape(nextFocusSkill.id)}"] button[data-action="toggle"]`
    );
    nextBtn?.focus();
  } else {
    elements.newSkillInput.focus();
  }

  if (removed) {
    showStatus(`"${removed.name}" supprimé.`, "info");
  }
}

elements.addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addSkill(elements.newSkillInput.value);
});

elements.calendarDays.addEventListener("click", (event) => {
  const card = event.target.closest(".day-card");
  if (!card?.dataset.dateKey) return;
  selectDay(card.dataset.dateKey);
});

function recordLinkActivation(event) {
  const link = event.target.closest(".platform-link");
  if (!link) return false;
  const tr = link.closest("tr[data-id]");
  const dateEl = link.parentElement?.querySelector(".cell-last-date");
  if (tr?.dataset.id && link.dataset.platform && dateEl) {
    recordApplication(tr.dataset.id, link.dataset.platform, dateEl);
  }
  return true;
}

elements.skillsTbody.addEventListener("auxclick", (event) => {
  if (event.button !== 1) return;
  recordLinkActivation(event);
});

elements.skillsTbody.addEventListener("click", (event) => {
  if (recordLinkActivation(event)) {
    return;
  }

  const btn = event.target.closest("button[data-action]");
  if (!btn) return;
  const tr = btn.closest("tr[data-id]");
  const skillId = tr?.dataset.id;
  if (!skillId) return;

  switch (btn.dataset.action) {
    case "toggle":
      toggleSkillMenu(skillId);
      break;
    case "edit":
      startEdit(skillId);
      break;
    case "delete":
      requestDelete(skillId);
      break;
    case "confirm-delete":
      deleteSkill(skillId);
      break;
    case "cancel-delete":
      cancelDelete();
      break;
    case "save-edit": {
      const input = tr.querySelector(".skill-edit-input");
      if (input) commitEdit(skillId, input.value);
      break;
    }
    case "cancel-edit":
      cancelEdit();
      break;
  }
});

elements.skillsTbody.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("skill-edit-input")) return;
  const tr = event.target.closest("tr[data-id]");
  if (!tr?.dataset.id) return;

  if (event.key === "Enter") {
    event.preventDefault();
    commitEdit(tr.dataset.id, event.target.value);
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelEdit();
  }
});

elements.prevMonthBtn.addEventListener("click", () => changeMonth(-1));
elements.nextMonthBtn.addEventListener("click", () => changeMonth(1));
elements.todayBtn.addEventListener("click", goToToday);
elements.exportSkillsBtn.addEventListener("click", () => {
  exportSkillsToJson();
});
elements.importSkillsBtn.addEventListener("click", () => {
  elements.importSkillsInput.value = "";
  elements.importSkillsInput.click();
});
elements.importSkillsInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  elements.importSkillsBtn.disabled = true;
  try {
    await importSkillsFromFile(file);
  } finally {
    elements.importSkillsBtn.disabled = false;
  }
});
elements.openJobsDbBtn.addEventListener("click", openJobsDb);
elements.backToSkillsBtn.addEventListener("click", closeJobsDb);
elements.jobsDbFilters.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-filter]");
  if (!btn) return;
  setJobsFilter(btn.dataset.filter);
});
elements.loadMoreJobsBtn.addEventListener("click", showMoreJobs);

elements.jobsDbTbody.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;
  const tr = btn.closest("tr[data-job-id]");
  const jobId = tr?.dataset.jobId;
  if (!jobId) return;

  switch (btn.dataset.action) {
    case "edit-docs":
      startEditJobDocs(jobId);
      break;
    case "save-docs":
      saveJobDocs(jobId, tr);
      break;
    case "cancel-docs":
      cancelEditJobDocs();
      break;
  }
});

elements.jobsDbTbody.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("jobs-docs-input")) return;
  const tr = event.target.closest("tr[data-job-id]");
  if (!tr?.dataset.jobId) return;

  if (event.key === "Enter") {
    event.preventDefault();
    saveJobDocs(tr.dataset.jobId, tr);
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelEditJobDocs();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes[STORAGE_KEYS.SKILLS]) {
    const nextSkills = changes[STORAGE_KEYS.SKILLS].newValue;
    const activeInput =
      editingId && document.activeElement?.classList?.contains("skill-edit-input")
        ? document.activeElement
        : null;
    const editDraft = activeInput
      ? {
          value: activeInput.value,
          selectionStart: activeInput.selectionStart,
          selectionEnd: activeInput.selectionEnd
        }
      : null;

    skills = Array.isArray(nextSkills) ? nextSkills : [];
    const ids = new Set(skills.map((s) => s.id));
    if (activeSkillId && !ids.has(activeSkillId)) activeSkillId = null;
    if (editingId && !ids.has(editingId)) editingId = null;
    if (confirmDeleteId && !ids.has(confirmDeleteId)) confirmDeleteId = null;

    render(editingId ? editDraft : null);
  }

  let datesDirty = false;
  if (changes[STORAGE_KEYS.CELL_CLICKS]) {
    const nextCellClicks = changes[STORAGE_KEYS.CELL_CLICKS].newValue;
    cellClicks =
      nextCellClicks && typeof nextCellClicks === "object" ? nextCellClicks : {};
    datesDirty = true;
  }
  if (changes[STORAGE_KEYS.DAY_CLICKS]) {
    const nextDayClicks = changes[STORAGE_KEYS.DAY_CLICKS].newValue;
    dayClicks =
      nextDayClicks && typeof nextDayClicks === "object" ? nextDayClicks : {};
    datesDirty = true;
  }
  if (datesDirty && !changes[STORAGE_KEYS.SKILLS]) {
    updateAllPlatformDates();
  }

  if (changes[STORAGE_KEYS.LINKEDIN_JOBS]) {
    const nextList = changes[STORAGE_KEYS.LINKEDIN_JOBS].newValue;
    linkedinJobs = Array.isArray(nextList) ? nextList : [];
    updateJobsDbButton();
    if (isJobsDbOpen) {
      if (editingJobDocsId !== null) {
        hasPendingJobsDbRender = true;
        elements.jobsDbTitle.textContent =
          activeJobsFilter === "all"
            ? `Base d'offres LinkedIn (${linkedinJobs.length})`
            : `Base d'offres LinkedIn (${linkedinJobs.filter((job) => (job.status || "consultée") === activeJobsFilter).length} / ${linkedinJobs.length})`;
      } else {
        hasPendingJobsDbRender = false;
        renderJobsDbTable(true);
      }
    }
  }
});

loadState();
