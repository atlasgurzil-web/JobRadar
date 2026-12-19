// Fonction injectée via chrome.scripting.executeScript : doit rester 100 % autonome
// (aucune référence à des imports ou variables de module externes).
export function attachEasyApplyClickListener() {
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
