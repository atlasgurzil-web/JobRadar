const STORAGE_KEYS = {
  SKILLS: "skills_list",
  CELL_CLICKS: "cell_clicks",
  DAY_CLICKS: "day_clicks",
  PRESETS_SEEDED_V2: "presets_seeded_v2",
  LINKEDIN_JOBS: "linkedin_jobs"
};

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
let activeSkillId = null;
let editingId = null;
let confirmDeleteId = null;
let statusTimer = null;
const initialDate = new Date();
let calendarYear = initialDate.getFullYear();
let calendarMonth = initialDate.getMonth();
let selectedDayKey = toDateKey(initialDate);

const elements = {
  skillsView: document.getElementById("skills-view"),
  jobsDbView: document.getElementById("jobs-db-view"),
  openJobsDbBtn: document.getElementById("open-jobs-db-btn"),
  backToSkillsBtn: document.getElementById("back-to-skills-btn"),
  jobsDbTitle: document.getElementById("jobs-db-title"),
  jobsDbTbody: document.getElementById("jobs-db-tbody"),
  jobsDbEmpty: document.getElementById("jobs-db-empty"),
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

function showStatus(message, type = "info") {
  clearTimeout(statusTimer);
  elements.statusMsg.textContent = message;
  elements.statusMsg.className = `status-msg ${type}`;
  elements.statusMsg.hidden = false;

  statusTimer = setTimeout(() => {
    elements.statusMsg.hidden = true;
  }, 3200);
}

async function saveSkills() {
  await chrome.storage.local.set({ [STORAGE_KEYS.SKILLS]: skills });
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

async function recordApplication(skillId, platformLabel, dateEl) {
  const now = new Date();
  const ts = now.getTime();
  const todayKey = toDateKey(now);
  const cellKey = getCellKey(skillId, platformLabel);

  cellClicks[cellKey] = ts;
  if (!dayClicks[todayKey] || typeof dayClicks[todayKey] !== "object") {
    dayClicks[todayKey] = {};
  }
  dayClicks[todayKey][cellKey] = ts;

  dateEl.textContent = formatRelativeWithTime(ts, now);
  dateEl.title = `Dernière candidature : ${now.toLocaleString("fr-FR")}`;

  await chrome.storage.local.set({
    [STORAGE_KEYS.CELL_CLICKS]: cellClicks,
    [STORAGE_KEYS.DAY_CLICKS]: dayClicks
  });

  if (selectedDayKey !== todayKey) {
    calendarYear = now.getFullYear();
    calendarMonth = now.getMonth();
    selectedDayKey = todayKey;
    renderCalendar(true);
    render();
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

function selectDay(dateKey) {
  selectedDayKey = dateKey;
  renderCalendar(false);
  render();
}

function renderCalendar(scrollToToday = true) {
  const now = new Date();
  const isCurrentMonth =
    calendarYear === now.getFullYear() && calendarMonth === now.getMonth();
  const todayDay = now.getDate();
  const monthDate = new Date(calendarYear, calendarMonth, 1);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

  elements.calendarMonthLabel.textContent = MONTH_YEAR_FORMATTER.format(monthDate);
  elements.calendarDays.innerHTML = "";

  const fragment = document.createDocumentFragment();
  let todayCard = null;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(calendarYear, calendarMonth, day);
    const dateKey = toDateKey(date);
    const weekday = WEEKDAY_FORMATTER.format(date).replace(".", "");

    const card = document.createElement("button");
    card.type = "button";
    card.className = "day-card";
    if (isCurrentMonth && day === todayDay) {
      card.classList.add("today");
      todayCard = card;
    }
    if (selectedDayKey === dateKey) {
      card.classList.add("selected");
    }
    card.setAttribute("aria-pressed", String(selectedDayKey === dateKey));
    card.title = FULL_DATE_FORMATTER.format(date);
    card.addEventListener("click", () => selectDay(dateKey));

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
  renderCalendar(true);
  render();
}

function updateJobsDbButton() {
  elements.openJobsDbBtn.textContent = `Base d'offres (${linkedinJobs.length})`;
}

function openJobsDb() {
  isJobsDbOpen = true;
  elements.skillsView.hidden = true;
  elements.jobsDbView.hidden = false;
  renderJobsDbTable();
}

function closeJobsDb() {
  isJobsDbOpen = false;
  elements.jobsDbView.hidden = true;
  elements.skillsView.hidden = false;
}

function renderJobsDbTable() {
  elements.jobsDbTitle.textContent = `Base d'offres LinkedIn (${linkedinJobs.length})`;
  elements.jobsDbTbody.innerHTML = "";

  if (linkedinJobs.length === 0) {
    elements.jobsDbEmpty.hidden = false;
    return;
  }

  elements.jobsDbEmpty.hidden = true;
  const now = new Date();
  const fragment = document.createDocumentFragment();

  for (const job of linkedinJobs) {
    const tr = document.createElement("tr");

    const titleTd = document.createElement("td");
    titleTd.className = "jobs-db-title";
    titleTd.textContent = job.title || "(Titre non trouvé)";

    const companyTd = document.createElement("td");
    companyTd.textContent = job.company || "—";

    const dateTs = job.lastSeenAt || job.firstSeenAt;
    const dateTd = document.createElement("td");
    dateTd.className = "jobs-db-muted";
    dateTd.textContent = dateTs ? formatRelativeWithTime(dateTs, now) : "—";

    const linkTd = document.createElement("td");
    const link = document.createElement("a");
    link.className = "platform-link";
    link.href = job.url || "#";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "lien";
    link.title = job.url || "";
    linkTd.appendChild(link);

    tr.append(titleTd, companyTd, dateTd, linkTd);
    fragment.appendChild(tr);
  }

  elements.jobsDbTbody.appendChild(fragment);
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
    await chrome.storage.local.set({
      [STORAGE_KEYS.SKILLS]: skills,
      [STORAGE_KEYS.PRESETS_SEEDED_V2]: true
    });
  }

  if (!data[STORAGE_KEYS.PRESETS_SEEDED_V2]) {
    const existingNames = new Set(skills.map((s) => s.name.trim().toLowerCase()));
    const additions = DEFAULT_SKILLS.filter(
      (name) => !existingNames.has(name.toLowerCase())
    ).map((name) => createSkillItem(name));

    if (additions.length > 0) {
      skills = [...skills, ...additions];
    }

    await chrome.storage.local.set({
      [STORAGE_KEYS.SKILLS]: skills,
      [STORAGE_KEYS.PRESETS_SEEDED_V2]: true
    });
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
  }

  if (Array.isArray(data[STORAGE_KEYS.LINKEDIN_JOBS])) {
    linkedinJobs = data[STORAGE_KEYS.LINKEDIN_JOBS];
  }

  updateJobsDbButton();
  renderCalendar(true);
  render();
}

function createIconButton(symbol, title, className, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = symbol;
  btn.title = title;
  btn.setAttribute("aria-label", title);
  btn.addEventListener("click", onClick);
  return btn;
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
  link.setAttribute("aria-label", `${platform.label} - ${skill.name}`);

  const dateEl = document.createElement("span");
  dateEl.className = "cell-last-date";
  if (typeof lastTs === "number") {
    dateEl.textContent = formatRelativeWithTime(lastTs, now);
    dateEl.title = `Dernière candidature : ${new Date(lastTs).toLocaleString("fr-FR")}`;
  } else {
    dateEl.textContent = "—";
  }

  link.addEventListener("click", () => {
    recordApplication(skill.id, platform.label, dateEl);
  });

  wrapper.append(link, dateEl);
  td.appendChild(wrapper);
  return td;
}

function render() {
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
    const tr = document.createElement("tr");
    tr.dataset.id = skill.id;

    const skillCell = document.createElement("td");
    const cellInner = document.createElement("div");
    cellInner.className = "skill-cell-inner";

    if (editingId === skill.id) {
      const editRow = document.createElement("div");
      editRow.className = "skill-edit-row";

      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "skill-edit-input";
      editInput.value = skill.name;
      editInput.maxLength = 80;
      editInput.setAttribute("aria-label", "Modifier le skill");

      editInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commitEdit(skill.id, editInput.value);
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelEdit();
        }
      });

      const actions = document.createElement("div");
      actions.className = "skill-actions";

      const saveBtn = createIconButton("✓", "Enregistrer", "icon-btn confirm", () =>
        commitEdit(skill.id, editInput.value)
      );
      const cancelBtn = createIconButton("✕", "Annuler", "icon-btn", cancelEdit);

      actions.append(saveBtn, cancelBtn);
      editRow.append(editInput, actions);
      cellInner.appendChild(editRow);

      requestAnimationFrame(() => {
        editInput.focus();
        editInput.select();
      });
    } else {
      const nameBtn = document.createElement("button");
      nameBtn.type = "button";
      nameBtn.className = `skill-name-btn${activeSkillId === skill.id ? " active" : ""}`;
      nameBtn.textContent = skill.name;
      nameBtn.title = `${skill.name} (cliquer pour modifier ou supprimer)`;
      nameBtn.setAttribute("aria-expanded", String(activeSkillId === skill.id));
      nameBtn.addEventListener("click", () => toggleSkillMenu(skill.id));

      cellInner.appendChild(nameBtn);

      if (activeSkillId === skill.id) {
        const actions = document.createElement("div");
        actions.className = "skill-actions";

        if (confirmDeleteId === skill.id) {
          const warnText = document.createElement("span");
          warnText.className = "confirm-delete-text";
          warnText.textContent = "Supprimer ?";

          const confirmBtn = createTextButton(
            "Confirmer",
            "btn-action btn-action-confirm-danger",
            () => deleteSkill(skill.id)
          );
          const cancelBtn = createTextButton("Annuler", "btn-action", cancelDelete);

          actions.append(warnText, confirmBtn, cancelBtn);
        } else {
          const editBtn = createTextButton("Modifier", "btn-action", () =>
            startEdit(skill.id)
          );
          const deleteBtn = createTextButton(
            "Supprimer",
            "btn-action btn-action-danger",
            () => requestDelete(skill.id)
          );

          actions.append(editBtn, deleteBtn);
        }

        cellInner.appendChild(actions);
      }
    }

    skillCell.appendChild(cellInner);
    tr.appendChild(skillCell);

    const encodedSkill = encodeURIComponent(skill.name);
    for (const platform of PLATFORMS) {
      tr.appendChild(createPlatformCell(platform, encodedSkill, skill, now, todayKey));
    }

    fragment.appendChild(tr);
  }

  elements.skillsTbody.appendChild(fragment);
}

function isDuplicate(name, excludeId = null) {
  const normalized = name.trim().toLowerCase();
  return skills.some(
    (skill) => skill.id !== excludeId && skill.name.toLowerCase() === normalized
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

  skills.unshift(createSkillItem(trimmed));
  await saveSkills();
  elements.newSkillInput.value = "";
  render();
  showStatus(`"${trimmed}" ajouté.`, "success");
}

function createTextButton(label, className, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

function toggleSkillMenu(id) {
  activeSkillId = activeSkillId === id ? null : id;
  confirmDeleteId = null;
  editingId = null;
  render();
}

function startEdit(id) {
  editingId = id;
  activeSkillId = null;
  confirmDeleteId = null;
  render();
}

function cancelEdit() {
  editingId = null;
  render();
}

function requestDelete(id) {
  confirmDeleteId = id;
  render();
}

function cancelDelete() {
  confirmDeleteId = null;
  render();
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

  const target = skills.find((s) => s.id === id);
  if (target) {
    target.name = trimmed;
    await saveSkills();
    showStatus("Skill modifié.", "success");
  }
  editingId = null;
  render();
}

async function deleteSkill(id) {
  const removed = skills.find((s) => s.id === id);
  skills = skills.filter((s) => s.id !== id);
  if (activeSkillId === id) {
    activeSkillId = null;
  }
  if (editingId === id) {
    editingId = null;
  }
  if (confirmDeleteId === id) {
    confirmDeleteId = null;
  }

  const prefix = `${id}::`;
  let cleanedClicks = false;
  for (const key of Object.keys(cellClicks)) {
    if (key.startsWith(prefix)) {
      delete cellClicks[key];
      cleanedClicks = true;
    }
  }
  for (const dayKey of Object.keys(dayClicks)) {
    const dayMap = dayClicks[dayKey];
    if (!dayMap || typeof dayMap !== "object") continue;
    for (const key of Object.keys(dayMap)) {
      if (key.startsWith(prefix)) {
        delete dayMap[key];
        cleanedClicks = true;
      }
    }
    if (Object.keys(dayMap).length === 0) {
      delete dayClicks[dayKey];
    }
  }

  if (cleanedClicks) {
    await chrome.storage.local.set({
      [STORAGE_KEYS.SKILLS]: skills,
      [STORAGE_KEYS.CELL_CLICKS]: cellClicks,
      [STORAGE_KEYS.DAY_CLICKS]: dayClicks
    });
  } else {
    await saveSkills();
  }

  render();
  if (removed) {
    showStatus(`"${removed.name}" supprimé.`, "info");
  }
}

elements.addForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addSkill(elements.newSkillInput.value);
});

elements.prevMonthBtn.addEventListener("click", () => changeMonth(-1));
elements.nextMonthBtn.addEventListener("click", () => changeMonth(1));
elements.todayBtn.addEventListener("click", goToToday);
elements.openJobsDbBtn.addEventListener("click", openJobsDb);
elements.backToSkillsBtn.addEventListener("click", closeJobsDb);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[STORAGE_KEYS.LINKEDIN_JOBS]) {
    const nextList = changes[STORAGE_KEYS.LINKEDIN_JOBS].newValue;
    linkedinJobs = Array.isArray(nextList) ? nextList : [];
    updateJobsDbButton();
    if (isJobsDbOpen) {
      renderJobsDbTable();
    }
  }
});

loadState();
