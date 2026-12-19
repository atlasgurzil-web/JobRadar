import {
  LINKEDIN_JOBS_STORAGE_KEY,
  JOB_STATUS_VIEWED,
  JOB_STATUS_UNCERTAIN,
  JOB_STATUS_SENT,
  normalizeDocumentLabel
} from "../shared/jobs.js";
import { buildCanonicalJobUrl } from "./url.js";

const MAX_STORED_JOBS = 500;
const REVISIT_COOLDOWN_MS = 60000;
const APPLY_CLICK_COOLDOWN_MS = 5000;

let storageQueue = Promise.resolve();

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

export function enqueueJobSave(jobId, jobInfo) {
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

export function enqueueJobApplyClick(jobId, applyType, rawUrl) {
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

export function enqueueJobConfirmed(jobId, rawUrl) {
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

export function enqueueJobDocuments(jobId, rawCvLabel, rawCoverLetterLabel) {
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
