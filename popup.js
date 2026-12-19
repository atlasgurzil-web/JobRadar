import { STORAGE_KEYS, JOBS_DB_PAGE_SIZE, DEFAULT_SKILLS } from "./popup/constants.js";
import { toDateKey, pruneOldDayClicks } from "./popup/dates.js";
import { createStatusNotifier } from "./popup/dom.js";
import { createCalendarController } from "./popup/calendar.js";
import { createJobsDbController } from "./popup/jobs-db.js";
import { createSkillItem, createSkillsController } from "./popup/skills.js";
import { createSkillsBackupController } from "./popup/skills-backup.js";

const initialDate = new Date();

const state = {
  skills: [],
  cellClicks: {},
  dayClicks: {},
  linkedinJobs: [],
  isJobsDbOpen: false,
  activeJobsFilter: "all",
  visibleJobsCount: JOBS_DB_PAGE_SIZE,
  editingJobDocsId: null,
  savingJobDocsId: null,
  hasPendingJobsDbRender: false,
  activeSkillId: null,
  editingId: null,
  confirmDeleteId: null,
  renderedCalendarMonthKey: "",
  renderedTodayKey: "",
  calendarYear: initialDate.getFullYear(),
  calendarMonth: initialDate.getMonth(),
  selectedDayKey: toDateKey(initialDate)
};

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

const showStatus = createStatusNotifier(elements.statusMsg);

let skillsController;

const calendarController = createCalendarController(state, elements, {
  onDaySelected: () => skillsController.updateAllPlatformDates()
});

skillsController = createSkillsController(state, elements, {
  showStatus,
  onDateJumpToToday: (now, todayKey) => {
    const targetMonthKey = `${now.getFullYear()}-${now.getMonth()}`;
    state.calendarYear = now.getFullYear();
    state.calendarMonth = now.getMonth();
    state.selectedDayKey = todayKey;

    if (
      state.renderedCalendarMonthKey !== targetMonthKey ||
      state.renderedTodayKey !== todayKey
    ) {
      calendarController.renderCalendar(true);
    } else {
      calendarController.syncCalendarSelection(true);
    }
  }
});

const jobsDbController = createJobsDbController(state, elements, { showStatus });

const backupController = createSkillsBackupController(state, {
  render: () => skillsController.render(),
  showStatus
});

async function loadState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.SKILLS,
    STORAGE_KEYS.CELL_CLICKS,
    STORAGE_KEYS.DAY_CLICKS,
    STORAGE_KEYS.PRESETS_SEEDED_V2,
    STORAGE_KEYS.LINKEDIN_JOBS
  ]);

  if (Array.isArray(data[STORAGE_KEYS.SKILLS])) {
    state.skills = data[STORAGE_KEYS.SKILLS];
  } else {
    state.skills = DEFAULT_SKILLS.map((name) => createSkillItem(name));
    try {
      await chrome.storage.local.set({
        [STORAGE_KEYS.SKILLS]: state.skills,
        [STORAGE_KEYS.PRESETS_SEEDED_V2]: true
      });
    } catch {
      showStatus("Impossible d'initialiser le stockage local.", "error");
    }
  }

  if (!data[STORAGE_KEYS.PRESETS_SEEDED_V2]) {
    const existingNames = new Set(state.skills.map((s) => s.name.trim().toLowerCase()));
    const additions = DEFAULT_SKILLS.filter(
      (name) => !existingNames.has(name.toLowerCase())
    ).map((name) => createSkillItem(name));

    const payload = { [STORAGE_KEYS.PRESETS_SEEDED_V2]: true };
    if (additions.length > 0) {
      state.skills = [...state.skills, ...additions];
      payload[STORAGE_KEYS.SKILLS] = state.skills;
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
    state.cellClicks = data[STORAGE_KEYS.CELL_CLICKS];
  }

  if (
    data[STORAGE_KEYS.DAY_CLICKS] &&
    typeof data[STORAGE_KEYS.DAY_CLICKS] === "object"
  ) {
    state.dayClicks = data[STORAGE_KEYS.DAY_CLICKS];
    if (pruneOldDayClicks(state.dayClicks, new Date())) {
      try {
        await chrome.storage.local.set({ [STORAGE_KEYS.DAY_CLICKS]: state.dayClicks });
      } catch {
        // Ignore non-blocking cleanup write error
      }
    }
  }

  if (Array.isArray(data[STORAGE_KEYS.LINKEDIN_JOBS])) {
    state.linkedinJobs = data[STORAGE_KEYS.LINKEDIN_JOBS];
  }

  jobsDbController.updateJobsDbButton();
  calendarController.renderCalendar(true);
  skillsController.render();
}

elements.addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  skillsController.addSkill(elements.newSkillInput.value);
});

elements.calendarDays.addEventListener("click", (event) => {
  const card = event.target.closest(".day-card");
  if (!card?.dataset.dateKey) return;
  calendarController.selectDay(card.dataset.dateKey);
});

elements.skillsTbody.addEventListener("auxclick", (event) => {
  if (event.button !== 1) return;
  skillsController.recordLinkActivation(event);
});

elements.skillsTbody.addEventListener("click", (event) => {
  if (skillsController.recordLinkActivation(event)) {
    return;
  }

  const btn = event.target.closest("button[data-action]");
  if (!btn) return;
  const tr = btn.closest("tr[data-id]");
  const skillId = tr?.dataset.id;
  if (!skillId) return;

  switch (btn.dataset.action) {
    case "toggle":
      skillsController.toggleSkillMenu(skillId);
      break;
    case "edit":
      skillsController.startEdit(skillId);
      break;
    case "delete":
      skillsController.requestDelete(skillId);
      break;
    case "confirm-delete":
      skillsController.deleteSkill(skillId);
      break;
    case "cancel-delete":
      skillsController.cancelDelete();
      break;
    case "save-edit": {
      const input = tr.querySelector(".skill-edit-input");
      if (input) skillsController.commitEdit(skillId, input.value);
      break;
    }
    case "cancel-edit":
      skillsController.cancelEdit();
      break;
  }
});

elements.skillsTbody.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("skill-edit-input")) return;
  const tr = event.target.closest("tr[data-id]");
  if (!tr?.dataset.id) return;

  if (event.key === "Enter") {
    event.preventDefault();
    skillsController.commitEdit(tr.dataset.id, event.target.value);
  } else if (event.key === "Escape") {
    event.preventDefault();
    skillsController.cancelEdit();
  }
});

elements.prevMonthBtn.addEventListener("click", () => calendarController.changeMonth(-1));
elements.nextMonthBtn.addEventListener("click", () => calendarController.changeMonth(1));
elements.todayBtn.addEventListener("click", calendarController.goToToday);
elements.exportSkillsBtn.addEventListener("click", () => {
  backupController.exportSkillsToJson();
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
    await backupController.importSkillsFromFile(file);
  } finally {
    elements.importSkillsBtn.disabled = false;
  }
});
elements.openJobsDbBtn.addEventListener("click", jobsDbController.openJobsDb);
elements.backToSkillsBtn.addEventListener("click", jobsDbController.closeJobsDb);
elements.jobsDbFilters.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-filter]");
  if (!btn) return;
  jobsDbController.setJobsFilter(btn.dataset.filter);
});
elements.loadMoreJobsBtn.addEventListener("click", jobsDbController.showMoreJobs);

elements.jobsDbTbody.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;
  const tr = btn.closest("tr[data-job-id]");
  const jobId = tr?.dataset.jobId;
  if (!jobId) return;

  switch (btn.dataset.action) {
    case "edit-docs":
      jobsDbController.startEditJobDocs(jobId);
      break;
    case "save-docs":
      jobsDbController.saveJobDocs(jobId, tr);
      break;
    case "cancel-docs":
      jobsDbController.cancelEditJobDocs();
      break;
  }
});

elements.jobsDbTbody.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("jobs-docs-input")) return;
  const tr = event.target.closest("tr[data-job-id]");
  if (!tr?.dataset.jobId) return;

  if (event.key === "Enter") {
    event.preventDefault();
    jobsDbController.saveJobDocs(tr.dataset.jobId, tr);
  } else if (event.key === "Escape") {
    event.preventDefault();
    jobsDbController.cancelEditJobDocs();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes[STORAGE_KEYS.SKILLS]) {
    const nextSkills = changes[STORAGE_KEYS.SKILLS].newValue;
    const activeInput =
      state.editingId && document.activeElement?.classList?.contains("skill-edit-input")
        ? document.activeElement
        : null;
    const editDraft = activeInput
      ? {
          value: activeInput.value,
          selectionStart: activeInput.selectionStart,
          selectionEnd: activeInput.selectionEnd
        }
      : null;

    state.skills = Array.isArray(nextSkills) ? nextSkills : [];
    const ids = new Set(state.skills.map((s) => s.id));
    if (state.activeSkillId && !ids.has(state.activeSkillId)) state.activeSkillId = null;
    if (state.editingId && !ids.has(state.editingId)) state.editingId = null;
    if (state.confirmDeleteId && !ids.has(state.confirmDeleteId)) state.confirmDeleteId = null;

    skillsController.render(state.editingId ? editDraft : null);
  }

  let datesDirty = false;
  if (changes[STORAGE_KEYS.CELL_CLICKS]) {
    const nextCellClicks = changes[STORAGE_KEYS.CELL_CLICKS].newValue;
    state.cellClicks =
      nextCellClicks && typeof nextCellClicks === "object" ? nextCellClicks : {};
    datesDirty = true;
  }
  if (changes[STORAGE_KEYS.DAY_CLICKS]) {
    const nextDayClicks = changes[STORAGE_KEYS.DAY_CLICKS].newValue;
    state.dayClicks =
      nextDayClicks && typeof nextDayClicks === "object" ? nextDayClicks : {};
    datesDirty = true;
  }
  if (datesDirty && !changes[STORAGE_KEYS.SKILLS]) {
    skillsController.updateAllPlatformDates();
  }

  if (changes[STORAGE_KEYS.LINKEDIN_JOBS]) {
    jobsDbController.handleJobsStorageChange(changes[STORAGE_KEYS.LINKEDIN_JOBS].newValue);
  }
});

loadState();
