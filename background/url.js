export function extractLinkedInJobId(rawUrl) {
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

export function buildCanonicalJobUrl(jobId, rawUrl) {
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

export function isLinkedInJobsPage(rawUrl) {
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
