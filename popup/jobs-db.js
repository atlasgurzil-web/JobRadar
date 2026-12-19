import {
  JOB_STATUS_VIEWED,
  JOB_STATUS_UNCERTAIN,
  JOB_STATUS_SENT,
  MAX_DOCUMENT_LABEL_LENGTH,
  normalizeDocumentLabel
} from "../shared/jobs.js";
import { JOBS_DB_PAGE_SIZE, JOBS_FILTER_LABELS } from "./constants.js";
import { formatRelativeWithTime } from "./dates.js";
import { createActionButton, getSafeHttpsUrl } from "./dom.js";

export function createJobsDbController(state, elements, { showStatus }) {
  function updateJobsDbButton() {
    elements.openJobsDbBtn.textContent = `Base d'offres (${state.linkedinJobs.length})`;
  }

  function updateJobsFilterButtons(counts) {
    for (const btn of elements.jobsDbFilters.children) {
      const filter = btn.dataset.filter;
      if (!Object.prototype.hasOwnProperty.call(JOBS_FILTER_LABELS, filter)) continue;
      const isSelected = state.activeJobsFilter === filter;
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
    if (state.activeJobsFilter === filter) return;
    state.activeJobsFilter = filter;
    state.visibleJobsCount = JOBS_DB_PAGE_SIZE;
    renderJobsDbTable();
  }

  function openJobsDb() {
    state.activeJobsFilter = "all";
    state.visibleJobsCount = JOBS_DB_PAGE_SIZE;
    state.isJobsDbOpen = true;
    elements.skillsView.hidden = true;
    elements.jobsDbView.hidden = false;
    renderJobsDbTable(false);
    elements.backToSkillsBtn.focus();
  }

  function populateJobDocsCell(docsTd, job) {
    docsTd.innerHTML = "";

    if (!job.jobId) {
      docsTd.textContent = "—";
      return;
    }

    if (state.editingJobDocsId === job.jobId) {
      const isSaving = state.savingJobDocsId === job.jobId;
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
      const job = state.linkedinJobs.find((item) => item.jobId === jobId);
      const docsTd = tr?.querySelector(".jobs-db-docs-cell");
      if (!job || !docsTd) continue;
      populateJobDocsCell(docsTd, job);
    }
  }

  function startEditJobDocs(jobId) {
    if (state.savingJobDocsId) return;
    const prevId = state.editingJobDocsId;
    state.editingJobDocsId = jobId;
    updateJobDocsCells([prevId, jobId]);
  }

  function cancelEditJobDocs() {
    if (state.savingJobDocsId) return;
    const prevId = state.editingJobDocsId;
    state.editingJobDocsId = null;
    if (state.hasPendingJobsDbRender) {
      state.hasPendingJobsDbRender = false;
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
    if (state.savingJobDocsId) return;

    const cvInput = tr.querySelector('input[data-field="cv"]');
    const coverInput = tr.querySelector('input[data-field="cover"]');
    const cvLabel = normalizeDocumentLabel(cvInput?.value || "");
    const coverLetterLabel = normalizeDocumentLabel(coverInput?.value || "");

    state.savingJobDocsId = jobId;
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
      state.savingJobDocsId = null;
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

    const targetJob = state.linkedinJobs.find((item) => item.jobId === jobId);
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

    if (state.editingJobDocsId === jobId) {
      state.editingJobDocsId = null;
    }

    if (state.isJobsDbOpen) {
      if (state.hasPendingJobsDbRender) {
        state.hasPendingJobsDbRender = false;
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
    state.isJobsDbOpen = false;
    state.editingJobDocsId = null;
    state.hasPendingJobsDbRender = false;
    elements.jobsDbView.hidden = true;
    elements.skillsView.hidden = false;
    elements.openJobsDbBtn.focus();
  }

  function showMoreJobs() {
    state.visibleJobsCount += JOBS_DB_PAGE_SIZE;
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

    const statusValue = job.status || JOB_STATUS_VIEWED;
    const statusBadge = statusTd.firstElementChild;
    if (statusBadge) {
      statusBadge.className = "jobs-status-badge";
      if (statusValue === JOB_STATUS_UNCERTAIN) {
        statusBadge.classList.add("jobs-status-badge--uncertain");
      } else if (statusValue === JOB_STATUS_SENT) {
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
      all: state.linkedinJobs.length,
      [JOB_STATUS_VIEWED]: 0,
      [JOB_STATUS_SENT]: 0,
      [JOB_STATUS_UNCERTAIN]: 0
    };
    const visibleJobs = [];
    let filteredTotal = 0;

    for (const job of state.linkedinJobs) {
      const status = job.status || JOB_STATUS_VIEWED;
      if (Object.prototype.hasOwnProperty.call(counts, status)) {
        counts[status] += 1;
      }
      if (state.activeJobsFilter === "all" || status === state.activeJobsFilter) {
        if (visibleJobs.length < state.visibleJobsCount) {
          visibleJobs.push(job);
        }
        filteredTotal += 1;
      }
    }

    updateJobsFilterButtons(counts);

    elements.jobsDbTitle.textContent =
      state.activeJobsFilter === "all"
        ? `Base d'offres LinkedIn (${state.linkedinJobs.length})`
        : `Base d'offres LinkedIn (${filteredTotal} / ${state.linkedinJobs.length})`;

    if (filteredTotal === 0) {
      elements.jobsDbTbody.innerHTML = "";
      elements.jobsDbEmpty.textContent =
        state.linkedinJobs.length === 0
          ? "Aucune offre LinkedIn enregistrée pour le moment."
          : `Aucune offre avec le statut « ${state.activeJobsFilter} ».`;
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

  function handleJobsStorageChange(nextList) {
    state.linkedinJobs = Array.isArray(nextList) ? nextList : [];
    updateJobsDbButton();
    if (state.isJobsDbOpen) {
      if (state.editingJobDocsId !== null) {
        state.hasPendingJobsDbRender = true;
        elements.jobsDbTitle.textContent =
          state.activeJobsFilter === "all"
            ? `Base d'offres LinkedIn (${state.linkedinJobs.length})`
            : `Base d'offres LinkedIn (${state.linkedinJobs.filter((job) => (job.status || JOB_STATUS_VIEWED) === state.activeJobsFilter).length} / ${state.linkedinJobs.length})`;
      } else {
        state.hasPendingJobsDbRender = false;
        renderJobsDbTable(true);
      }
    }
  }

  return {
    updateJobsDbButton,
    updateJobsFilterButtons,
    setJobsFilter,
    openJobsDb,
    startEditJobDocs,
    cancelEditJobDocs,
    saveJobDocs,
    closeJobsDb,
    showMoreJobs,
    renderJobsDbTable,
    handleJobsStorageChange
  };
}
