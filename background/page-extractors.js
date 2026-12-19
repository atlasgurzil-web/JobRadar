// Fonction injectée via chrome.scripting.executeScript : doit rester 100 % autonome
// (aucune référence à des imports ou variables de module externes).
export async function extractJobFromLinkedInPage(expectedJobId) {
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
