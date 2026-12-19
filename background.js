const LINKEDIN_JOBS_STORAGE_KEY = "linkedin_jobs";
const JOB_STATUS_VIEWED = "consultée";
const JOB_STATUS_UNCERTAIN = "incertaine";
const JOB_STATUS_SENT = "envoyée";
const MAX_STORED_JOBS = 500;
const MAX_DOCUMENT_LABEL_LENGTH = 60;
const DETECTION_DELAY_MS = 250;
const REVISIT_COOLDOWN_MS = 60000;

const pendingTimersByTab = new Map();
const inFlightJobByTab = new Map();
const completedJobByTab = new Map();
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
    if (!parsed.pathname.startsWith("/jobs")) return null;

    const paramId =
      parsed.searchParams.get("currentJobId") ||
      parsed.searchParams.get("selectedJobId") ||
      parsed.searchParams.get("jobId");
    if (paramId) return paramId;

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
  const TITLE_SELECTORS = [
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-details-jobs-unified-top-card__job-title",
    ".jobs-unified-top-card__job-title h1",
    ".jobs-unified-top-card__job-title",
    "h2.top-card-layout__title",
    "h1.topcard__title",
    '[class*="job-details-jobs-unified-top-card"] h1',
    '[class*="job-title"] h1',
    '[class*="job-title"]',
    ".scaffold-layout__detail h1",
    ".scaffold-layout__detail h2"
  ];

  const COMPANY_SELECTORS = [
    ".job-details-jobs-unified-top-card__company-name a",
    ".job-details-jobs-unified-top-card__company-name",
    ".jobs-unified-top-card__company-name a",
    ".jobs-unified-top-card__company-name",
    "a.topcard__org-name-link",
    ".topcard__flavor--black-link",
    '[class*="job-details-jobs-unified-top-card"] a[href*="/company/"]',
    '[class*="company-name"] a',
    '[class*="company-name"]',
    '.scaffold-layout__detail a[href*="/company/"]'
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

  const getCurrentPageJobId = () => {
    try {
      const parsed = new URL(window.location.href);
      const paramId =
        parsed.searchParams.get("currentJobId") ||
        parsed.searchParams.get("selectedJobId") ||
        parsed.searchParams.get("jobId");
      if (paramId) return paramId;
      const match = parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  };

  const getRenderedDetailJobId = () => {
    const link = document.querySelector(
      '.job-details-jobs-unified-top-card__job-title a[href*="/jobs/view/"], ' +
        '.jobs-unified-top-card__job-title a[href*="/jobs/view/"], ' +
        '[class*="job-title"] a[href*="/jobs/view/"]'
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

    const detailJobId = getRenderedDetailJobId();
    const isDetailSynced = !detailJobId || detailJobId === expectedJobId;

    const detailTitle = isDetailSynced ? readFirstText(document, TITLE_SELECTORS) : "";
    const detailCompany = isDetailSynced ? readFirstText(document, COMPANY_SELECTORS) : "";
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

  const cardFallback = readFromJobCard(expectedJobId);
  let fallbackTitle = readFirstText(document, TITLE_SELECTORS) || cardFallback.title;
  let fallbackCompany = readFirstText(document, COMPANY_SELECTORS) || cardFallback.company;

  if (!fallbackTitle || !fallbackCompany) {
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

function enqueueJobSave(jobId, jobInfo) {
  storageQueue = storageQueue.then(async () => {
    const data = await chrome.storage.local.get([LINKEDIN_JOBS_STORAGE_KEY]);
    const list = Array.isArray(data[LINKEDIN_JOBS_STORAGE_KEY])
      ? data[LINKEDIN_JOBS_STORAGE_KEY]
      : [];

    const now = Date.now();
    const canonicalUrl = buildCanonicalJobUrl(jobId, jobInfo.url);
    const existingIndex = list.findIndex((item) => item.jobId === jobId);

    if (existingIndex === 0) {
      const prev = list[0];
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
      entry = {
        ...prev,
        jobId,
        title: jobInfo.title || prev.title || "",
        company: jobInfo.company || prev.company || "",
        url: canonicalUrl || prev.url || "",
        status: prev.status || JOB_STATUS_VIEWED,
        firstSeenAt: prev.firstSeenAt || prev.detectedAt || now,
        lastSeenAt: now,
        visitCount: (prev.visitCount || 1) + 1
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
    if (list.length > MAX_STORED_JOBS) {
      list.length = MAX_STORED_JOBS;
    }

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });

  return storageQueue;
}

function enqueueJobApplyClick(jobId, applyType, rawUrl) {
  storageQueue = storageQueue.then(async () => {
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
      const nextStatus =
        prev.status === JOB_STATUS_SENT ? JOB_STATUS_SENT : JOB_STATUS_UNCERTAIN;
      entry = {
        ...prev,
        url: canonicalUrl || prev.url || "",
        status: nextStatus,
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
    if (list.length > MAX_STORED_JOBS) {
      list.length = MAX_STORED_JOBS;
    }

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });

  return storageQueue;
}

function enqueueJobConfirmed(jobId, rawUrl) {
  storageQueue = storageQueue.then(async () => {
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
      entry = {
        ...prev,
        url: canonicalUrl || prev.url || "",
        status: JOB_STATUS_SENT,
        applyType: prev.applyType || "simplifiée",
        appliedAt: now,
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
    if (list.length > MAX_STORED_JOBS) {
      list.length = MAX_STORED_JOBS;
    }

    await chrome.storage.local.set({
      [LINKEDIN_JOBS_STORAGE_KEY]: list
    });
  });

  return storageQueue;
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
    completedJobByTab.set(tabId, expectedJobId);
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
    return isLinkedInHost && parsed.pathname.startsWith("/jobs");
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
    if (isSearchFilterElement(element)) {
      return null;
    }

    const ariaLabel = normalizeText(element.getAttribute("aria-label"));
    const visibleText = normalizeText(element.innerText || element.textContent);

    if (
      ariaLabel.includes("filter") ||
      ariaLabel.includes("filtre") ||
      visibleText.includes("filter") ||
      visibleText.includes("filtre")
    ) {
      return null;
    }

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
    const visibleText = normalizeText(element.innerText || element.textContent);
    const submitLabels = [
      "submit application",
      "envoyer la candidature",
      "soumettre la candidature"
    ];

    return (
      matchesAnyLabel(visibleText, submitLabels) ||
      matchesAnyLabel(ariaLabel, submitLabels)
    );
  };

  const hasConfirmationOnPage = () => {
    const confirmationTexts = [
      "your application was sent",
      "application submitted",
      "votre candidature a été envoyée",
      "candidature envoyée"
    ];

    const containers = document.querySelectorAll(
      '[role="dialog"], .artdeco-modal, .artdeco-toast-item, .artdeco-inline-feedback--success, .jobs-s-apply, .jobs-apply-button--top-card'
    );
    for (const node of containers) {
      const text = normalizeText(node.innerText || node.textContent);
      if (confirmationTexts.some((phrase) => text.includes(phrase))) {
        return true;
      }
    }

    const detailArea = document.querySelector(
      ".scaffold-layout__detail, .jobs-details__main-content, .jobs-unified-top-card, .job-details-jobs-unified-top-card__container--two-pane"
    );
    if (detailArea) {
      const detailText = normalizeText(detailArea.innerText || detailArea.textContent);
      if (
        detailText.includes("candidature envoyée") ||
        /\bapplied\b/.test(detailText)
      ) {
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

  const scheduleConfirmationCheck = (submitUrl) => {
    clearConfirmChecks();
    let confirmed = false;

    const runCheck = () => {
      if (confirmed || !hasConfirmationOnPage()) {
        return;
      }
      confirmed = true;
      clearConfirmChecks();

      showApplyBanner("confirmed");
      console.log("[Skills Manager] Candidature simplifiée confirmée et enregistrée.");

      if (typeof chrome !== "undefined" && chrome.runtime?.id) {
        chrome.runtime
          .sendMessage({
            type: "APPLICATION_CONFIRMED",
            url: submitUrl || window.location.href,
            timestamp: Date.now()
          })
          .catch(() => {
            // Ignore si le service worker n'est pas joignable
          });
      }
    };

    for (const delayMs of [600, 1500, 3000]) {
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

      if (isEasyApplySubmitButton(clickedElement)) {
        scheduleConfirmationCheck(window.location.href);
        return;
      }

      const applyType = detectApplyType(clickedElement);
      if (!applyType) {
        return;
      }

      showApplyBanner(applyType);
      console.log(`[Skills Manager] Clic détecté (${applyType}).`);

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
  if (!isLinkedInJobsPage(rawUrl)) {
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: attachEasyApplyClickListener
    });
  } catch {
    // Ignore si l'onglet n'est pas encore accessible
  }
}

async function detectExistingLinkedInTab() {
  try {
    const tabs = await chrome.tabs.query({ url: "https://*.linkedin.com/jobs/*" });
    for (const tab of tabs) {
      if (tab?.id && tab.url) {
        ensureEasyApplyListener(tab.id, tab.url);
      }
    }
    const activeOrFirst = tabs.find((t) => t.active) || tabs[0];
    if (!activeOrFirst?.id || !activeOrFirst.url) return;
    const jobId = extractLinkedInJobId(activeOrFirst.url);
    if (jobId) {
      scheduleDetection(activeOrFirst.id, jobId);
    }
  } catch {
    // Ignore si aucun onglet LinkedIn accessible
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading" && !changeInfo.url) {
    completedJobByTab.delete(tabId);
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
    return;
  }

  if (changeInfo.url && completedJobByTab.get(tabId) !== jobId) {
    completedJobByTab.delete(tabId);
  }

  scheduleDetection(tabId, jobId);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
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

  const targetUrl = message.url || sender?.tab?.url || "";
  const jobId = extractLinkedInJobId(targetUrl);

  if (message.type === "APPLICATION_CONFIRMED") {
    if (jobId) {
      enqueueJobConfirmed(jobId, targetUrl).catch((error) => {
        console.warn("[Skills Manager] Confirmation candidature ignorée :", error?.message || error);
      });
    }
    console.log("[Skills Manager] Candidature confirmée :", {
      jobId,
      tabId: sender?.tab?.id ?? null,
      url: targetUrl
    });
    sendResponse({ received: true });
    return false;
  }

  if (jobId) {
    enqueueJobApplyClick(jobId, message.applyType, targetUrl).catch((error) => {
      console.warn("[Skills Manager] Mise à jour clic candidature ignorée :", error?.message || error);
    });
  }

  console.log("[Skills Manager] Message candidature reçu :", {
    applyType: message.applyType || "",
    jobId,
    tabId: sender?.tab?.id ?? null,
    url: targetUrl
  });
  sendResponse({ received: true });
  return false;
});

chrome.runtime.onInstalled.addListener(detectExistingLinkedInTab);
chrome.runtime.onStartup.addListener(detectExistingLinkedInTab);
