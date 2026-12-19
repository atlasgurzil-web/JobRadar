import { extractLinkedInJobId, isLinkedInJobsPage } from "./background/url.js";
import {
  enqueueJobSave,
  enqueueJobApplyClick,
  enqueueJobConfirmed,
  enqueueJobDocuments
} from "./background/jobs-storage.js";
import { extractJobFromLinkedInPage } from "./background/page-extractors.js";
import { attachEasyApplyClickListener } from "./background/apply-listener.js";

const DETECTION_DELAY_MS = 250;

const pendingTimersByTab = new Map();
const inFlightJobByTab = new Map();
const completedJobByTab = new Map();
const retriedIncompleteJobByTab = new Map();
const listenerInjectedTabs = new Set();

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
});

function clearPendingTimer(tabId) {
  const timerId = pendingTimersByTab.get(tabId);
  if (timerId !== undefined) {
    clearTimeout(timerId);
    pendingTimersByTab.delete(tabId);
  }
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
