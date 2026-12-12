const LINKEDIN_JOBS_STORAGE_KEY = "linkedin_jobs";
const MAX_STORED_JOBS = 500;
const DETECTION_DELAY_MS = 250;
const REVISIT_COOLDOWN_MS = 60000;
const SAME_PAGE_DEDUP_MS = 5000;

const LINKEDIN_JOBS_URL_FILTER = {
  url: [
    { hostEquals: "linkedin.com", pathPrefix: "/jobs" },
    { hostSuffix: ".linkedin.com", pathPrefix: "/jobs" }
  ]
};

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

function resetTabTracking(tabId) {
  clearPendingTimer(tabId);
  inFlightJobByTab.delete(tabId);
  completedJobByTab.delete(tabId);
}

/**
 * Injected on-demand into a LinkedIn Jobs tab to read title and company
 * for expectedJobId without keeping a persistent content script or observer.
 */
async function extractJobFromLinkedInPage(expectedJobId) {
  const DETAIL_ROOT_SELECTORS =
    ".scaffold-layout__detail, .jobs-search__job-details--container, .job-view-layout, main";
  const TOP_CARD_SELECTORS =
    ".job-details-jobs-unified-top-card__container--two-pane, .job-details-jobs-unified-top-card, .jobs-unified-top-card, .top-card-layout";

  const FAST_TITLE_SELECTORS = [
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-details-jobs-unified-top-card__job-title",
    ".jobs-unified-top-card__job-title h1",
    ".jobs-unified-top-card__job-title",
    "h2.top-card-layout__title",
    "h1.topcard__title",
    ".scaffold-layout__detail h1",
    ".scaffold-layout__detail h2"
  ];

  const FAST_COMPANY_SELECTORS = [
    ".job-details-jobs-unified-top-card__company-name a",
    ".job-details-jobs-unified-top-card__company-name",
    ".jobs-unified-top-card__company-name a",
    ".jobs-unified-top-card__company-name",
    "a.topcard__org-name-link",
    ".topcard__flavor--black-link",
    '.scaffold-layout__detail a[href*="/company/"]'
  ];

  const FALLBACK_TITLE_SELECTORS = [
    '[class*="job-details-jobs-unified-top-card"] h1',
    '[class*="job-title"] h1',
    '[class*="job-title"]'
  ];

  const FALLBACK_COMPANY_SELECTORS = [
    '[class*="job-details-jobs-unified-top-card"] a[href*="/company/"]',
    '[class*="company-name"] a',
    '[class*="company-name"]'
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

  const getRenderedDetailJobId = (root) => {
    const link = (root || document).querySelector(
      '.job-details-jobs-unified-top-card__job-title a[href*="/jobs/view/"], ' +
        '.jobs-unified-top-card__job-title a[href*="/jobs/view/"]'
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

  const RETRY_DELAYS_MS = [300, 500, 800, 1100];
  let cachedCardInfo = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    if (getCurrentPageJobId() !== expectedJobId) {
      return { stale: true };
    }

    const detailRoot = document.querySelector(DETAIL_ROOT_SELECTORS) || document;
    const topCard = detailRoot.querySelector(TOP_CARD_SELECTORS) || detailRoot;
    const detailJobId = getRenderedDetailJobId(topCard);
    const isDetailSynced = !detailJobId || detailJobId === expectedJobId;

    const detailTitle = isDetailSynced
      ? readFirstText(topCard, FAST_TITLE_SELECTORS)
      : "";
    const detailCompany = isDetailSynced
      ? readFirstText(topCard, FAST_COMPANY_SELECTORS)
      : "";

    if (!cachedCardInfo || !cachedCardInfo.title || !cachedCardInfo.company) {
      cachedCardInfo = readFromJobCard(expectedJobId);
    }

    const title = detailTitle || cachedCardInfo.title;
    const company = detailCompany || cachedCardInfo.company;

    if (title && company) {
      return { title, company };
    }

    if (title && attempt >= 1) {
      return { title, company };
    }

    if (attempt < RETRY_DELAYS_MS.length) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }

  if (getCurrentPageJobId() !== expectedJobId) {
    return { stale: true };
  }

  const detailRoot = document.querySelector(DETAIL_ROOT_SELECTORS) || document;
  const topCard = detailRoot.querySelector(TOP_CARD_SELECTORS) || detailRoot;
  const cardFallback = cachedCardInfo || readFromJobCard(expectedJobId);

  let fallbackTitle =
    readFirstText(topCard, FAST_TITLE_SELECTORS) ||
    readFirstText(detailRoot, FALLBACK_TITLE_SELECTORS) ||
    cardFallback.title;
  let fallbackCompany =
    readFirstText(topCard, FAST_COMPANY_SELECTORS) ||
    readFirstText(detailRoot, FALLBACK_COMPANY_SELECTORS) ||
    cardFallback.company;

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
    company: fallbackCompany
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
      const isRecentRevisit = now - (prev.lastSeenAt || 0) < REVISIT_COOLDOWN_MS;

      if (isRecentRevisit && !hasNewTitle && !hasNewCompany && !needsUrlCleanup) {
        return;
      }
    }

    let entry;
    if (existingIndex !== -1) {
      const prev = list[existingIndex];
      entry = {
        jobId,
        title: jobInfo.title || prev.title || "",
        company: jobInfo.company || prev.company || "",
        url: canonicalUrl || prev.url || "",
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

    await enqueueJobSave(expectedJobId, {
      ...jobInfo,
      url: tab.url
    });
    completedJobByTab.set(tabId, { jobId: expectedJobId, at: Date.now() });
  } catch (error) {
    console.warn("[Skills Manager] Détection LinkedIn ignorée :", error?.message || error);
  } finally {
    if (inFlightJobByTab.get(tabId) === expectedJobId) {
      inFlightJobByTab.delete(tabId);
    }
  }
}

function scheduleDetection(tabId, jobId, allowRefresh = false) {
  if (inFlightJobByTab.get(tabId) === jobId) {
    return;
  }

  const completed = completedJobByTab.get(tabId);
  if (completed && completed.jobId === jobId) {
    if (!allowRefresh || Date.now() - completed.at < SAME_PAGE_DEDUP_MS) {
      return;
    }
  }

  clearPendingTimer(tabId);

  const timerId = setTimeout(() => {
    pendingTimersByTab.delete(tabId);
    detectAndStoreJob(tabId, jobId);
  }, DETECTION_DELAY_MS);

  pendingTimersByTab.set(tabId, timerId);
}

async function detectExistingLinkedInTab() {
  try {
    const tabs = await chrome.tabs.query({ url: "https://*.linkedin.com/jobs/*" });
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

function handleLinkedInNavigation(details, allowRefresh) {
  if (details.frameId !== 0) return;

  const jobId = extractLinkedInJobId(details.url);
  if (!jobId) {
    resetTabTracking(details.tabId);
    return;
  }

  if (completedJobByTab.get(details.tabId)?.jobId !== jobId) {
    completedJobByTab.delete(details.tabId);
  }

  scheduleDetection(details.tabId, jobId, allowRefresh);
}

chrome.webNavigation.onCompleted.addListener(
  (details) => handleLinkedInNavigation(details, true),
  LINKEDIN_JOBS_URL_FILTER
);

chrome.webNavigation.onHistoryStateUpdated.addListener(
  (details) => handleLinkedInNavigation(details, false),
  LINKEDIN_JOBS_URL_FILTER
);

chrome.tabs.onRemoved.addListener(resetTabTracking);

chrome.runtime.onInstalled.addListener(detectExistingLinkedInTab);
chrome.runtime.onStartup.addListener(detectExistingLinkedInTab);
