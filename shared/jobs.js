export const LINKEDIN_JOBS_STORAGE_KEY = "linkedin_jobs";
export const JOB_STATUS_VIEWED = "consultée";
export const JOB_STATUS_UNCERTAIN = "incertaine";
export const JOB_STATUS_SENT = "envoyée";
export const MAX_DOCUMENT_LABEL_LENGTH = 60;

export function normalizeDocumentLabel(value) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_DOCUMENT_LABEL_LENGTH);
}
