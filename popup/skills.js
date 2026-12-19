import { STORAGE_KEYS, PLATFORMS } from "./constants.js";
import {
  toDateKey,
  getCellKey,
  getCellTimestampForDay,
  formatRelativeWithTime
} from "./dates.js";
import { createActionButton, applyDateText } from "./dom.js";

export function createSkillItem(name) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim()
  };
}

export function createSkillsController(state, elements, { showStatus, onDateJumpToToday }) {
  async function saveSkills(nextSkills = state.skills) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SKILLS]: nextSkills });
  }

  async function recordApplication(skillId, platformLabel, dateEl) {
    const now = new Date();
    const ts = now.getTime();
    const todayKey = toDateKey(now);
    const cellKey = getCellKey(skillId, platformLabel);

    const hadPrevCell = Object.prototype.hasOwnProperty.call(state.cellClicks, cellKey);
    const prevCellTs = state.cellClicks[cellKey];
    const prevDayObj = state.dayClicks[todayKey];
    const hadPrevDayObj = Boolean(prevDayObj && typeof prevDayObj === "object");
    const hadPrevDayCell =
      hadPrevDayObj && Object.prototype.hasOwnProperty.call(prevDayObj, cellKey);
    const prevDayCellTs = hadPrevDayObj ? prevDayObj[cellKey] : undefined;
    const prevDateText = dateEl.textContent;
    const prevDateTitle = dateEl.getAttribute("title");

    state.cellClicks[cellKey] = ts;
    if (!hadPrevDayObj) {
      state.dayClicks[todayKey] = {};
    }
    state.dayClicks[todayKey][cellKey] = ts;

    dateEl.textContent = formatRelativeWithTime(ts, now);
    dateEl.title = `Dernière candidature : ${now.toLocaleString("fr-FR")}`;

    try {
      await chrome.storage.local.set({
        [STORAGE_KEYS.CELL_CLICKS]: state.cellClicks,
        [STORAGE_KEYS.DAY_CLICKS]: state.dayClicks
      });
    } catch {
      if (hadPrevCell) {
        state.cellClicks[cellKey] = prevCellTs;
      } else {
        delete state.cellClicks[cellKey];
      }
      if (!hadPrevDayObj) {
        delete state.dayClicks[todayKey];
      } else if (hadPrevDayCell) {
        state.dayClicks[todayKey][cellKey] = prevDayCellTs;
      } else {
        delete state.dayClicks[todayKey][cellKey];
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

    if (state.selectedDayKey !== todayKey) {
      onDateJumpToToday(now, todayKey);
      updateAllPlatformDates();
    }
  }

  function createPlatformCell(platform, encodedSkill, skill, now, todayKey) {
    const td = document.createElement("td");
    const lastTs =
      state.selectedDayKey === todayKey
        ? state.cellClicks[getCellKey(skill.id, platform.label)]
        : getCellTimestampForDay(
            state.dayClicks,
            state.cellClicks,
            skill.id,
            platform.label,
            state.selectedDayKey
          );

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

    if (state.editingId === skill.id) {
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
    nameBtn.className = `skill-name-btn${state.activeSkillId === skill.id ? " active" : ""}`;
    nameBtn.textContent = skill.name;
    nameBtn.title = `${skill.name} (cliquer pour modifier ou supprimer)`;
    nameBtn.dataset.action = "toggle";
    nameBtn.setAttribute("aria-expanded", String(state.activeSkillId === skill.id));

    cellInner.appendChild(nameBtn);

    if (state.activeSkillId !== skill.id) return;

    const actions = document.createElement("div");
    actions.className = "skill-actions";

    if (state.confirmDeleteId === skill.id) {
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
    populateSkillCell(cellInner, skill, state.editingId === skill.id ? editDraft : null);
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
      const skill = state.skills.find((s) => s.id === id);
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
    const isToday = state.selectedDayKey === todayKey;

    for (const tr of elements.skillsTbody.children) {
      const skillId = tr.dataset.id;
      if (!skillId) continue;

      for (const dateEl of tr.querySelectorAll(".cell-last-date")) {
        const platformLabel = dateEl.dataset.platform;
        if (!platformLabel) continue;
        const lastTs = isToday
          ? state.cellClicks[getCellKey(skillId, platformLabel)]
          : getCellTimestampForDay(
              state.dayClicks,
              state.cellClicks,
              skillId,
              platformLabel,
              state.selectedDayKey
            );
        applyDateText(dateEl, lastTs, now);
      }
    }
  }

  function render(editDraft = null) {
    elements.skillsTbody.innerHTML = "";

    if (state.skills.length === 0) {
      elements.emptyState.hidden = false;
      elements.emptyState.textContent = "Aucun skill enregistré. Ajoutez-en un ci-dessus.";
      return;
    }

    elements.emptyState.hidden = true;

    const now = new Date();
    const todayKey = toDateKey(now);
    const fragment = document.createDocumentFragment();

    for (const skill of state.skills) {
      fragment.appendChild(createSkillRow(skill, now, todayKey, editDraft));
    }

    elements.skillsTbody.appendChild(fragment);
  }

  function isDuplicate(name, excludeId = null) {
    const normalized = name.trim().toLowerCase();
    return state.skills.some(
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

    const nextSkills = [createSkillItem(trimmed), ...state.skills];
    try {
      await saveSkills(nextSkills);
    } catch {
      showStatus("Impossible d'ajouter le skill.", "error");
      return;
    }

    state.skills = nextSkills;
    elements.newSkillInput.value = "";
    render();
    showStatus(`"${trimmed}" ajouté.`, "success");
  }

  function toggleSkillMenu(id) {
    const affected = [state.activeSkillId, state.editingId, id];
    state.activeSkillId = state.activeSkillId === id ? null : id;
    state.confirmDeleteId = null;
    state.editingId = null;
    updateSkillRows(affected, false, { id, action: "toggle" });
  }

  function startEdit(id) {
    const affected = [state.activeSkillId, state.editingId, id];
    state.editingId = id;
    state.activeSkillId = null;
    state.confirmDeleteId = null;
    updateSkillRows(affected);
  }

  function cancelEdit() {
    const previousEditingId = state.editingId;
    state.editingId = null;
    updateSkillRows(
      [previousEditingId],
      false,
      previousEditingId ? { id: previousEditingId, action: "toggle" } : null
    );
  }

  function requestDelete(id) {
    state.confirmDeleteId = id;
    updateSkillRows([id], false, { id, action: "cancel-delete" });
  }

  function cancelDelete() {
    const previousConfirmId = state.confirmDeleteId;
    state.confirmDeleteId = null;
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

    const targetIndex = state.skills.findIndex((s) => s.id === id);
    if (targetIndex !== -1) {
      const nextSkills = state.skills.map((s, idx) =>
        idx === targetIndex ? { ...s, name: trimmed } : s
      );
      try {
        await saveSkills(nextSkills);
      } catch {
        showStatus("Impossible de modifier le skill.", "error");
        return;
      }
      state.skills = nextSkills;
      showStatus("Skill modifié.", "success");
    }
    state.editingId = null;
    updateSkillRows([id], true, { id, action: "toggle" });
  }

  async function deleteSkill(id) {
    const removedIndex = state.skills.findIndex((s) => s.id === id);
    const removed = removedIndex !== -1 ? state.skills[removedIndex] : null;
    const nextSkills = state.skills.filter((s) => s.id !== id);

    const prefix = `${id}::`;
    let cleanedClicks = false;
    const nextCellClicks = {};
    for (const [key, value] of Object.entries(state.cellClicks)) {
      if (key.startsWith(prefix)) {
        cleanedClicks = true;
      } else {
        nextCellClicks[key] = value;
      }
    }

    const nextDayClicks = {};
    for (const [dayKey, dayMap] of Object.entries(state.dayClicks)) {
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

    state.skills = nextSkills;
    if (cleanedClicks) {
      state.cellClicks = nextCellClicks;
      state.dayClicks = nextDayClicks;
    }
    if (state.activeSkillId === id) state.activeSkillId = null;
    if (state.editingId === id) state.editingId = null;
    if (state.confirmDeleteId === id) state.confirmDeleteId = null;

    render();

    const nextFocusSkill = state.skills[Math.min(removedIndex, state.skills.length - 1)];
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

  return {
    saveSkills,
    recordApplication,
    updateAllPlatformDates,
    render,
    addSkill,
    toggleSkillMenu,
    startEdit,
    cancelEdit,
    requestDelete,
    cancelDelete,
    commitEdit,
    deleteSkill,
    recordLinkActivation
  };
}
