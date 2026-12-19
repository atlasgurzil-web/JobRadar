const LINKEDIN_JOBS_STORAGE_KEY = "linkedin_jobs";
const JOB_STATUS_VIEWED = "consultée";
const JOB_STATUS_UNCERTAIN = "incertaine";
const JOB_STATUS_SENT = "envoyée";
const MAX_STORED_JOBS = 500;
const MAX_DOCUMENT_LABEL_LENGTH = 60;
const DETECTION_DELAY_MS = 250;
const REVISIT_COOLDOWN_MS = 60000;
const APPLY_CLICK_COOLDOWN_MS = 5000;

const pendingTimersByTab = new Map();
const inFlightJobByTab = new Map();
const completedJobByTab = new Map();
const retriedIncompleteJobByTab = new Map();
const listenerInjectedTabs = new Set();
let storageQueue = Promise.resolve();

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
});

function extractLinkedInJobId(rawUrl) {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname !== "linkedin.com" &&
      !parsed.hostname.endsWith(".linkedin.com")
    ) {
      return null;
    }
    if (parsed.pathname !== "/jobs" && !parsed.pathname.startsWith("/jobs/")) {
      return null;
    }

    const paramId =
      parsed.searchParams.get("currentJobId") ||
      parsed.searchParams.get("selectedJobId") ||
      parsed.searchParams.get("jobId");
    if (paramId && /^\d+$/.test(paramId)) return paramId;

    const viewMatch = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/);
    return viewMatch ? viewMatch[1] : null;
  } catch {
    return null;
  }
}

function buildCanonicalJobUrl(jobId, rawUrl) {
  if (jobId && /^\d+$/.test(jobId)) {
    return `https://www.linkedin.com/jobs/view/${jobId}/`;
  }
  if (!rawUrl) return "";
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "";
  }
}

function clearPendingTimer(tabId) {
  const timerId = pendingTimersByTab.get(tabId);
  if (timerId !== undefined) {
    clearTimeout(timerId);
    pendingTimersByTab.delete(tabId);
  }
}

async function extractJobFromLinkedInPage(expectedJobId) {
  const TOP_TITLE_SELECTORS = [
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-details-jobs-unified-top-card__job-title",
    ".jobs-unified-top-card__job-title h1",
    ".jobs-unified-top-card__job-title",
    "h2.top-card-layout__title",
    "h1.topcard__title",
    '[class*="job-details-jobs-unified-top-card"] h1'
  ];

  const SCOPED_TITLE_SELECTORS = [
    '[class*="job-title"] h1',
    "h1"
  ];

  const TOP_COMPANY_SELECTORS = [
    ".job-details-jobs-unified-top-card__company-name a",
    ".job-details-jobs-unified-top-card__company-name",
    ".jobs-unified-top-card__company-name a",
    ".jobs-unified-top-card__company-name",
    "a.topcard__org-name-link",
    ".topcard__flavor--black-link",
    '[class*="job-details-jobs-unified-top-card"] a[href*="/company/"]'
  ];

  const SCOPED_COMPANY_SELECTORS = [
    '[class*="company-name"] a',
    '[class*="company-name"]',
    'a[href*="/company/"]'
  ];

  const readFirstText = (root, selectors) => {
    if (!root) return "";
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      const text = (el?.textContent || "").replace(/\s+/g, " ").trim();
      if (text) return text;
    }
    return "";
  };

  const isViewJobPage = () => /\/jobs\/view\//.test(window.location.pathname);

  const getDetailRoot = () => {
    const detailPane = document.querySelector(
      ".scaffold-layout__detail, .jobs-details__main-content, .job-details-jobs-unified-top-card__container--two-pane, .jobs-unified-top-card"
    );
    if (detailPane) return detailPane;
    if (isViewJobPage()) {
      return document.querySelector(".jobs-details, .job-view-layout, main");
    }
    return null;
  };

  const readTitle = (detailRoot) =>
    readFirstText(detailRoot || document, TOP_TITLE_SELECTORS) ||
    readFirstText(detailRoot, SCOPED_TITLE_SELECTORS);

  const readCompany = (detailRoot) =>
    readFirstText(detailRoot || document, TOP_COMPANY_SELECTORS) ||
    readFirstText(detailRoot, SCOPED_COMPANY_SELECTORS);

  const getCurrentPageJobId = () => {
    try {
      const parsed = new URL(window.location.href);
      if (parsed.pathname !== "/jobs" && !parsed.pathname.startsWith("/jobs/")) {
        return null;
      }
      const paramId =
        parsed.searchParams.get("currentJobId") ||
        parsed.searchParams.get("selectedJobId") ||
        parsed.searchParams.get("jobId");
      if (paramId && /^\d+$/.test(paramId)) return paramId;
      const match = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  };

  const getRenderedDetailJobId = (detailRoot) => {
    const link =
      document.querySelector(
        '.job-details-jobs-unified-top-card__job-title a[href*="/jobs/view/"], ' +
          '.jobs-unified-top-card__job-title a[href*="/jobs/view/"]'
      ) ||
      detailRoot?.querySelector(
        '[class*="job-title"] a[href*="/jobs/view/"], h1 a[href*="/jobs/view/"]'
      );
    const href = link?.getAttribute("href");
    if (!href) return null;
    const match = href.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/);
    return match ? match[1] : null;
  };

  const readFromJobCard = (jobId) => {
    const escapedId = CSS.escape(jobId);
    const card = document.querySelector(
      `[data-job-id="${escapedId}"], [data-occludable-job-id="${escapedId}"]`
    );
    if (!card) return { title: "", company: "" };

    const title = readFirstText(card, [
      ".job-card-list__title--link strong",
      ".job-card-list__title--link",
      ".artdeco-entity-lockup__title strong",
      ".artdeco-entity-lockup__title a",
      ".artdeco-entity-lockup__title",
      'a[href*="/jobs/view/"] strong',
      'a[href*="/jobs/view/"]'
    ]);

    const company = readFirstText(card, [
      ".artdeco-entity-lockup__subtitle span",
      ".artdeco-entity-lockup__subtitle",
      ".job-card-container__primary-description",
      ".job-card-container__company-name"
    ]);

    return { title, company };
  };

  const readFromDocumentTitle = () => {
    const cleaned = (document.title || "")
      .replace(/^\(\d+\)\s*/, "")
      .replace(/\s*\|\s*LinkedIn\s*$/i, "")
      .trim();
    if (!cleaned) return { title: "", company: "" };
    const parts = cleaned.split(/\s*\|\s*/);
    if (parts.length >= 2) {
      return { title: parts[0].trim(), company: parts[1].trim() };
    }
    return { title: cleaned, company: "" };
  };

  const MAX_ATTEMPTS = 8;
  const RETRY_DELAY_MS = 350;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (getCurrentPageJobId() !== expectedJobId) {
      return { stale: true };
    }

    const detailRoot = getDetailRoot();
    const detailJobId = getRenderedDetailJobId(detailRoot);
    const isDetailSynced = !detailJobId || detailJobId === expectedJobId;

    const detailTitle = isDetailSynced ? readTitle(detailRoot) : "";
    const detailCompany = isDetailSynced ? readCompany(detailRoot) : "";
    const cardInfo = readFromJobCard(expectedJobId);

    const title = detailTitle || cardInfo.title;
    const company = detailCompany || cardInfo.company;

    if (title && company) {
      return { title, company, url: window.location.href };
    }

    if (title && attempt >= 2) {
      return { title, company, url: window.location.href };
    }

    if (attempt < MAX_ATTEMPTS - 1) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }

  if (getCurrentPageJobId() !== expectedJobId) {
    return { stale: true };
  }

  const finalDetailRoot = getDetailRoot();
  const finalDetailJobId = getRenderedDetailJobId(finalDetailRoot);
  const isFinalDetailSynced =
    !finalDetailJobId || finalDetailJobId === expectedJobId;
  const cardFallback = readFromJobCard(expectedJobId);
  const detailFallbackTitle = isFinalDetailSynced ? readTitle(finalDetailRoot) : "";
  const detailFallbackCompany = isFinalDetailSynced ? readCompany(finalDetailRoot) : "";
  let fallbackTitle = detailFallbackTitle || cardFallback.title;
  let fallbackCompany = detailFallbackCompany || cardFallback.company;

  if ((!fallbackTitle || !fallbackCompany) && isViewJobPage()) {
    const fromDocTitle = readFromDocumentTitle();
    if (!fallbackTitle) fallbackTitle = fromDocTitle.title;
    if (!fallbackCompany) fallbackCompany = fromDocTitle.company;
  }

  if (!fallbackTitle && !fallbackCompany) {
    return null;
  }

  return {
    title: fallbackTitle,
    company: fallbackCompany,
    url: window.location.href
  };
}

function runQueuedStorageTask(taskFn) {
  const task = storageQueue.then(taskFn);
  storageQueue = task.catch(() => {});
  return task;
}

function trimStoredJobs(list) {
  if (list.length <= MAX_STORED_JOBS) return;
  for (let i = list.length - 1; i >= 0 && list.length > MAX_STORED_JOBS; i -= 1) {
    if (list[i]?.status !== JOB_STATUS_SENT) {
      list.splice(i, 1);
    }
  }
  if (list.length > MAX_STORED_JOBS) {
    list.length = MAX_STORED_JOBS;
  }
}

function enqueueJobSave(jobId, jobInfo) {
  return runQueuedStorageTask(async () => {
    const data = await chrome.storage.local.get([LINKEDIN_JOBS_STORAGE_KEY]);
    const list = Array.isArray(data[LINKEDIN_JOBS_STORAGE_KEY])
      ? data[LINKEDIN_JOBS_STORAGE_KEY]
      : [];

    const now = Date.now();
    const canonicalUrl = buildCanonicalJobUrl(jobId, jobInfo.url);
    const existingIndex = list.findIndex((item) => item.jobId === jobId);

    if (existingIndex !== -1) {
      const prev = list[existingIndex];
      const hasNewTitle = Boolean(jobInfo.title && !prev.title);
      const hasNewCompany = Boolean(jobInfo.company && !prev.company);
      const needsUrlCleanup = Boolean(canonicalUrl && prev.url !== canonicalUrl);
      const needsDefaultStatus = !prev.status;
      const isRecentRevisit = now - (prev.lastSeenAt || 0) < REVISIT_COOLDOWN_MS;

      if (
        isRecentRevisit &&
        !hasNewTitle &&
        !hasNewCompany &&
        !needsUrlCleanup &&
        !needsDefaultStatus
      ) {
        return;
      }
    }

    let entry;
    if (existingIndex !== -1) {
      const prev = list[existingIndex];
      const wasMetadataEmpty =
        !prev.title &&
        !prev.company &&
        now - (prev.firstSeenAt || prev.detectedAt || now) < REVISIT_COOLDOWN_MS;
      entry = {
        ...prev,
        jobId,
        title: jobInfo.title || prev.title || "",
        company: jobInfo.company || prev.company || "",
        url: canonicalUrl || prev.url || "",
        status: prev.status || JOB_STATUS_VIEWED,
        firstSeenAt: prev.firstSeenAt || prev.detectedAt || now,
        lastSeenAt: now,
        visitCount: wasMetadataEmpty ? prev.visitCount || 1 : (prev.visitCount || 1) + 1
      };
      list.splice(existingIndex, 1);
    } else {
      entry = {
        jobId,
        title: jobInfo.title,
        company: jobInfo.company,
        url: canonicalUrl,
        status: JOB_STATUS_VIEWED,
        firstSeenAt: now,
        lastSeenAt: now,
        visitCount: 1
      };
    }

    list.unshift(entry);
    trimStoredJobs(list);

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });
}

function enqueueJobApplyClick(jobId, applyType, rawUrl) {
  if (applyType !== "easy_apply" && applyType !== "external_apply") {
    return Promise.resolve();
  }

  return runQueuedStorageTask(async () => {
    const data = await chrome.storage.local.get([LINKEDIN_JOBS_STORAGE_KEY]);
    const list = Array.isArray(data[LINKEDIN_JOBS_STORAGE_KEY])
      ? data[LINKEDIN_JOBS_STORAGE_KEY]
      : [];

    const now = Date.now();
    const canonicalUrl = buildCanonicalJobUrl(jobId, rawUrl);
    const normalizedType = applyType === "easy_apply" ? "simplifiée" : "normale";
    const existingIndex = list.findIndex((item) => item.jobId === jobId);

    let entry;
    if (existingIndex !== -1) {
      const prev = list[existingIndex];
      if (prev.status === JOB_STATUS_SENT) {
        return;
      }
      const isDuplicateClick =
        prev.status === JOB_STATUS_UNCERTAIN &&
        prev.applyType === normalizedType &&
        (!canonicalUrl || prev.url === canonicalUrl) &&
        now - (prev.lastApplyClickAt || 0) < APPLY_CLICK_COOLDOWN_MS;
      if (isDuplicateClick) {
        return;
      }
      entry = {
        ...prev,
        url: canonicalUrl || prev.url || "",
        status: JOB_STATUS_UNCERTAIN,
        applyType: normalizedType,
        lastSeenAt: now,
        lastApplyClickAt: now
      };
      list.splice(existingIndex, 1);
    } else {
      entry = {
        jobId,
        title: "",
        company: "",
        url: canonicalUrl,
        status: JOB_STATUS_UNCERTAIN,
        applyType: normalizedType,
        firstSeenAt: now,
        lastSeenAt: now,
        lastApplyClickAt: now,
        visitCount: 1
      };
    }

    list.unshift(entry);
    trimStoredJobs(list);

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });
}

function enqueueJobConfirmed(jobId, rawUrl) {
  return runQueuedStorageTask(async () => {
    const data = await chrome.storage.local.get([LINKEDIN_JOBS_STORAGE_KEY]);
    const list = Array.isArray(data[LINKEDIN_JOBS_STORAGE_KEY])
      ? data[LINKEDIN_JOBS_STORAGE_KEY]
      : [];

    const now = Date.now();
    const canonicalUrl = buildCanonicalJobUrl(jobId, rawUrl);
    const existingIndex = list.findIndex((item) => item.jobId === jobId);

    let entry;
    if (existingIndex !== -1) {
      const prev = list[existingIndex];
      if (
        prev.status === JOB_STATUS_SENT &&
        Boolean(prev.appliedAt) &&
        Boolean(prev.applyType) &&
        (!canonicalUrl || prev.url === canonicalUrl)
      ) {
        return;
      }
      entry = {
        ...prev,
        url: canonicalUrl || prev.url || "",
        status: JOB_STATUS_SENT,
        applyType: prev.applyType || "simplifiée",
        appliedAt: prev.appliedAt || now,
        lastSeenAt: now
      };
      list.splice(existingIndex, 1);
    } else {
      entry = {
        jobId,
        title: "",
        company: "",
        url: canonicalUrl,
        status: JOB_STATUS_SENT,
        applyType: "simplifiée",
        firstSeenAt: now,
        lastSeenAt: now,
        appliedAt: now,
        visitCount: 1
      };
    }

    list.unshift(entry);
    trimStoredJobs(list);

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });
}

function normalizeDocumentLabel(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_DOCUMENT_LABEL_LENGTH);
}

function enqueueJobDocuments(jobId, rawCvLabel, rawCoverLetterLabel) {
  return new Promise((resolve) => {
    storageQueue = storageQueue
      .catch(() => {})
      .then(async () => {
        try {
          const data = await chrome.storage.local.get([LINKEDIN_JOBS_STORAGE_KEY]);
          const list = Array.isArray(data[LINKEDIN_JOBS_STORAGE_KEY])
            ? data[LINKEDIN_JOBS_STORAGE_KEY]
            : [];

          const existingIndex = list.findIndex((item) => item.jobId === jobId);
          if (existingIndex === -1) {
            resolve({ ok: false, error: "Offre introuvable dans la base locale." });
            return;
          }

          const prev = list[existingIndex];
          const cvLabel = normalizeDocumentLabel(rawCvLabel);
          const coverLetterLabel = normalizeDocumentLabel(rawCoverLetterLabel);
          const hasSameCv = cvLabel
            ? prev.cvLabel === cvLabel
            : !Object.prototype.hasOwnProperty.call(prev, "cvLabel");
          const hasSameCover = coverLetterLabel
            ? prev.coverLetterLabel === coverLetterLabel
            : !Object.prototype.hasOwnProperty.call(prev, "coverLetterLabel");

          if (hasSameCv && hasSameCover) {
            resolve({ ok: true, cvLabel, coverLetterLabel, unchanged: true });
            return;
          }

          const updated = { ...prev };
          if (cvLabel) {
            updated.cvLabel = cvLabel;
          } else {
            delete updated.cvLabel;
          }

          if (coverLetterLabel) {
            updated.coverLetterLabel = coverLetterLabel;
          } else {
            delete updated.coverLetterLabel;
          }

          list[existingIndex] = updated;
          await chrome.storage.local.set({
            [LINKEDIN_JOBS_STORAGE_KEY]: list
          });

          resolve({ ok: true, cvLabel, coverLetterLabel });
        } catch (error) {
          resolve({
            ok: false,
            error: error?.message || "Impossible d'enregistrer les documents."
          });
        }
      });
  });
}

async function detectAndStoreJob(tabId, expectedJobId) {
  inFlightJobByTab.set(tabId, expectedJobId);
  try {
    const tab = await chrome.tabs.get(tabId);
    if (extractLinkedInJobId(tab?.url) !== expectedJobId) {
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractJobFromLinkedInPage,
      args: [expectedJobId]
    });

    const jobInfo = results?.[0]?.result;
    if (!jobInfo || jobInfo.stale) {
      return;
    }

    await enqueueJobSave(expectedJobId, jobInfo);
    if (jobInfo.title && jobInfo.company) {
      completedJobByTab.set(tabId, expectedJobId);
      retriedIncompleteJobByTab.delete(tabId);
    } else if (retriedIncompleteJobByTab.get(tabId) === expectedJobId) {
      completedJobByTab.set(tabId, expectedJobId);
    } else {
      retriedIncompleteJobByTab.set(tabId, expectedJobId);
    }
  } catch (error) {
    console.warn("[Skills Manager] Détection LinkedIn ignorée :", error?.message || error);
  } finally {
    if (inFlightJobByTab.get(tabId) === expectedJobId) {
      inFlightJobByTab.delete(tabId);
    }
  }
}

function scheduleDetection(tabId, jobId) {
  if (
    completedJobByTab.get(tabId) === jobId ||
    inFlightJobByTab.get(tabId) === jobId
  ) {
    return;
  }

  clearPendingTimer(tabId);

  const timerId = setTimeout(() => {
    pendingTimersByTab.delete(tabId);
    detectAndStoreJob(tabId, jobId);
  }, DETECTION_DELAY_MS);

  pendingTimersByTab.set(tabId, timerId);
}

function isLinkedInJobsPage(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const isLinkedInHost =
      parsed.hostname === "linkedin.com" ||
      parsed.hostname.endsWith(".linkedin.com");
    return (
      isLinkedInHost &&
      (parsed.pathname === "/jobs" || parsed.pathname.startsWith("/jobs/"))
    );
  } catch {
    return false;
  }
}

function attachEasyApplyClickListener() {
  if (window.__skillsManagerEasyApplyListenerAttached) {
    return;
  }
  window.__skillsManagerEasyApplyListenerAttached = true;

  const normalizeText = (value) =>
    (value || "").replace(/\s+/g, " ").trim().toLowerCase();

  const getCurrentPageJobId = () => {
    try {
      const parsed = new URL(window.location.href);
      if (parsed.pathname !== "/jobs" && !parsed.pathname.startsWith("/jobs/")) {
        return null;
      }
      const paramId =
        parsed.searchParams.get("currentJobId") ||
        parsed.searchParams.get("selectedJobId") ||
        parsed.searchParams.get("jobId");
      if (paramId && /^\d+$/.test(paramId)) return paramId;
      const match = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  };

  let bannerTimerId = null;

  const showApplyBanner = (bannerType) => {
    const existing = document.getElementById("skills-manager-easy-apply-banner");
    if (existing) {
      existing.remove();
    }
    if (bannerTimerId !== null) {
      clearTimeout(bannerTimerId);
      bannerTimerId = null;
    }

    const bannerConfig = {
      easy_apply: {
        text: "Skills Manager : Candidature simplifiée détectée",
        color: "#10b981"
      },
      external_apply: {
        text: "Skills Manager : Candidature externe détectée",
        color: "#3b82f6"
      },
      confirmed: {
        text: "Skills Manager : Candidature envoyée !",
        color: "#16a34a"
      }
    };
    const config = bannerConfig[bannerType] || bannerConfig.easy_apply;

    const banner = document.createElement("div");
    banner.id = "skills-manager-easy-apply-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.textContent = config.text;
    Object.assign(banner.style, {
      position: "fixed",
      bottom: "16px",
      right: "16px",
      zIndex: "2147483647",
      padding: "10px 14px",
      borderRadius: "8px",
      backgroundColor: "#111827",
      color: "#ffffff",
      borderLeft: `4px solid ${config.color}`,
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "13px",
      fontWeight: "600",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.25)",
      pointerEvents: "none"
    });

    const container = document.body || document.documentElement;
    if (!container) {
      return;
    }
    container.appendChild(banner);

    bannerTimerId = setTimeout(() => {
      banner.remove();
      bannerTimerId = null;
    }, 3000);
  };

  const isSearchFilterElement = (element) => {
    if (
      element.hasAttribute("aria-pressed") ||
      element.hasAttribute("aria-checked")
    ) {
      return true;
    }

    if (element.classList.contains("search-reusables__filter-pill-button")) {
      return true;
    }

    return Boolean(
      element.closest(
        "#search-reusables__filters-bar, " +
          ".search-reusables__filter-list, " +
          ".search-reusables__primary-filter, " +
          ".search-reusables__filter-value-container, " +
          ".reusable-search-filters-trigger-dropdown__container, " +
          ".jobs-search-filters, " +
          ".jobs-search-advanced-filters, " +
          '[class*="filter-pill"], ' +
          '[class*="filters-bar"]'
      )
    );
  };

  const matchesAnyLabel = (value, labels) =>
    labels.some((label) => value === label || value.startsWith(`${label} `));

  const detectApplyType = (element) => {
    if (
      isSearchFilterElement(element) ||
      element.closest('[role="dialog"], .artdeco-modal, .jobs-easy-apply-modal')
    ) {
      return null;
    }

    const ariaLabel = normalizeText(element.getAttribute("aria-label"));
    const visibleText = normalizeText(element.textContent);

    const easyApplyLabels = ["easy apply", "candidature simplifiée"];
    if (
      matchesAnyLabel(visibleText, easyApplyLabels) ||
      matchesAnyLabel(ariaLabel, easyApplyLabels)
    ) {
      return "easy_apply";
    }

    const externalApplyLabels = ["apply", "postuler"];
    if (
      matchesAnyLabel(visibleText, externalApplyLabels) ||
      matchesAnyLabel(ariaLabel, externalApplyLabels)
    ) {
      return "external_apply";
    }

    return null;
  };

  const isEasyApplySubmitButton = (element) => {
    const inModal = Boolean(
      element.closest('[role="dialog"], .artdeco-modal, .jobs-easy-apply-modal')
    );
    if (!inModal) {
      return false;
    }

    const ariaLabel = normalizeText(element.getAttribute("aria-label"));
    const visibleText = normalizeText(element.textContent);
    const submitLabels = [
      "submit application",
      "envoyer la candidature",
      "envoyer ma candidature",
      "soumettre la candidature"
    ];

    return (
      matchesAnyLabel(visibleText, submitLabels) ||
      matchesAnyLabel(ariaLabel, submitLabels)
    );
  };

  const hasConfirmationOnPage = (preExistingToasts) => {
    const confirmationTexts = [
      "your application was sent",
      "application submitted",
      "votre candidature a été envoyée",
      "candidature envoyée"
    ];

    const feedbackContainers = document.querySelectorAll(
      '[role="dialog"], .artdeco-modal, .artdeco-inline-feedback--success, .jobs-s-apply, .jobs-apply-button--top-card'
    );
    for (const node of feedbackContainers) {
      const text = normalizeText(node.textContent);
      if (confirmationTexts.some((phrase) => text.includes(phrase))) {
        return true;
      }
    }

    const toasts = document.querySelectorAll(".artdeco-toast-item");
    for (const toast of toasts) {
      if (preExistingToasts.has(toast)) {
        continue;
      }
      const text = normalizeText(toast.textContent);
      if (confirmationTexts.some((phrase) => text.includes(phrase))) {
        return true;
      }
    }

    const statusNodes = document.querySelectorAll(
      ".artdeco-inline-feedback--success, .jobs-s-apply"
    );
    for (const node of statusNodes) {
      const text = normalizeText(node.textContent);
      if (/\bapplied\b/.test(text)) {
        return true;
      }
    }

    return false;
  };

  let confirmCheckTimers = [];

  const clearConfirmChecks = () => {
    for (const timerId of confirmCheckTimers) {
      clearTimeout(timerId);
    }
    confirmCheckTimers = [];
  };

  const scheduleConfirmationCheck = (submitUrl, expectedJobId) => {
    clearConfirmChecks();
    const preExistingToasts = new Set(
      document.querySelectorAll(".artdeco-toast-item")
    );
    let confirmed = false;

    const runCheck = () => {
      if (confirmed) {
        return;
      }
      const currentJobId = getCurrentPageJobId();
      if (!currentJobId || currentJobId !== expectedJobId) {
        clearConfirmChecks();
        return;
      }
      if (!hasConfirmationOnPage(preExistingToasts)) {
        return;
      }
      confirmed = true;
      clearConfirmChecks();

      showApplyBanner("confirmed");

      if (typeof chrome !== "undefined" && chrome.runtime?.id) {
        chrome.runtime
          .sendMessage({
            type: "APPLICATION_CONFIRMED",
            url: submitUrl,
            timestamp: Date.now()
          })
          .catch(() => {
            // Ignore si le service worker n'est pas joignable
          });
      }
    };

    for (const delayMs of [600, 1500, 3000, 5000]) {
      confirmCheckTimers.push(setTimeout(runCheck, delayMs));
    }
  };

  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) {
        return;
      }

      const clickedElement = event.target.closest('button, a, [role="button"]');
      if (!clickedElement) {
        return;
      }

      const currentJobId = getCurrentPageJobId();
      if (!currentJobId) {
        return;
      }

      if (isEasyApplySubmitButton(clickedElement)) {
        scheduleConfirmationCheck(window.location.href, currentJobId);
        return;
      }

      const applyType = detectApplyType(clickedElement);
      if (!applyType) {
        return;
      }

      showApplyBanner(applyType);

      if (typeof chrome !== "undefined" && chrome.runtime?.id) {
        chrome.runtime
          .sendMessage({
            type: "APPLY_BUTTON_CLICKED",
            applyType,
            url: window.location.href,
            timestamp: Date.now()
          })
          .catch(() => {
            // Ignore si le service worker n'est pas joignable
          });
      }
    },
    true
  );
}

async function ensureEasyApplyListener(tabId, rawUrl) {
  if (!isLinkedInJobsPage(rawUrl) || listenerInjectedTabs.has(tabId)) {
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: attachEasyApplyClickListener
    });
    listenerInjectedTabs.add(tabId);
  } catch {
    // Ignore si l'onglet n'est pas encore accessible
  }
}

async function detectExistingLinkedInTab() {
  try {
    const tabs = await chrome.tabs.query({ url: "https://*.linkedin.com/jobs/*" });
    const liveTabs = tabs.filter((tab) => tab?.id && tab.url && !tab.discarded);
    for (const tab of liveTabs) {
      ensureEasyApplyListener(tab.id, tab.url);
    }
    const activeOrFirst = liveTabs.find((t) => t.active) || liveTabs[0];
    if (!activeOrFirst) return;
    const jobId = extractLinkedInJobId(activeOrFirst.url);
    if (jobId) {
      scheduleDetection(activeOrFirst.id, jobId);
    }
  } catch {
    // Ignore si aucun onglet LinkedIn accessible
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading") {
    listenerInjectedTabs.delete(tabId);
    if (!changeInfo.url) {
      completedJobByTab.delete(tabId);
      retriedIncompleteJobByTab.delete(tabId);
    }
    return;
  }

  if (!changeInfo.url && changeInfo.status !== "complete") {
    return;
  }

  const currentUrl = changeInfo.url || tab?.url;
  if (isLinkedInJobsPage(currentUrl)) {
    ensureEasyApplyListener(tabId, currentUrl);
  }

  const jobId = extractLinkedInJobId(currentUrl);

  if (!jobId) {
    clearPendingTimer(tabId);
    inFlightJobByTab.delete(tabId);
    completedJobByTab.delete(tabId);
    retriedIncompleteJobByTab.delete(tabId);
    return;
  }

  if (changeInfo.url && completedJobByTab.get(tabId) !== jobId) {
    completedJobByTab.delete(tabId);
    retriedIncompleteJobByTab.delete(tabId);
  }

  scheduleDetection(tabId, jobId);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.discarded) {
      return;
    }
    if (isLinkedInJobsPage(tab?.url)) {
      ensureEasyApplyListener(tabId, tab.url);
    }
    const jobId = extractLinkedInJobId(tab?.url);
    if (jobId) {
      scheduleDetection(tabId, jobId);
    }
  } catch {
    // Ignore si l'onglet n'est plus disponible
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  clearPendingTimer(tabId);
  inFlightJobByTab.delete(tabId);
  completedJobByTab.delete(tabId);
  retriedIncompleteJobByTab.delete(tabId);
  listenerInjectedTabs.delete(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "UPDATE_JOB_DOCUMENTS") {
    const extensionOrigin = chrome.runtime.getURL("");
    if (
      sender?.id !== chrome.runtime.id ||
      typeof sender?.url !== "string" ||
      !sender.url.startsWith(extensionOrigin)
    ) {
      sendResponse({ ok: false, error: "Origine non autorisée." });
      return false;
    }

    const jobId = typeof message.jobId === "string" ? message.jobId.trim() : "";
    if (!jobId) {
      sendResponse({ ok: false, error: "Identifiant d'offre manquant." });
      return false;
    }

    if (
      (message.cvLabel !== undefined && typeof message.cvLabel !== "string") ||
      (message.coverLetterLabel !== undefined &&
        typeof message.coverLetterLabel !== "string")
    ) {
      sendResponse({ ok: false, error: "Labels de documents invalides." });
      return false;
    }

    enqueueJobDocuments(
      jobId,
      message.cvLabel ?? "",
      message.coverLetterLabel ?? ""
    ).then((res) => sendResponse(res));
    return true;
  }

  if (
    message?.type !== "APPLY_BUTTON_CLICKED" &&
    message?.type !== "APPLICATION_CONFIRMED"
  ) {
    return false;
  }

  if (sender?.id !== chrome.runtime.id || !isLinkedInJobsPage(sender?.tab?.url)) {
    return false;
  }

  const targetUrl = message.url || sender.tab.url;
  if (!isLinkedInJobsPage(targetUrl)) {
    return false;
  }

  const jobId = extractLinkedInJobId(targetUrl);
  if (!jobId) {
    sendResponse({ received: false });
    return false;
  }

  if (message.type === "APPLICATION_CONFIRMED") {
    enqueueJobConfirmed(jobId, targetUrl).catch((error) => {
      console.warn("[Skills Manager] Confirmation candidature ignorée :", error?.message || error);
    });
    sendResponse({ received: true });
    return false;
  }

  if (message.applyType !== "easy_apply" && message.applyType !== "external_apply") {
    sendResponse({ received: false });
    return false;
  }

  enqueueJobApplyClick(jobId, message.applyType, targetUrl).catch((error) => {
    console.warn("[Skills Manager] Mise à jour clic candidature ignorée :", error?.message || error);
  });

  sendResponse({ received: true });
  return false;
});

chrome.runtime.onInstalled.addListener(detectExistingLinkedInTab);
chrome.runtime.onStartup.addListener(detectExistingLinkedInTab);
