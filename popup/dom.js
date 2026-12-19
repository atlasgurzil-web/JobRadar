import { formatRelativeWithTime } from "./dates.js";

export function createStatusNotifier(statusMsgEl) {
  let statusTimer = null;

  return function showStatus(message, type = "info", durationMs = 3200) {
    clearTimeout(statusTimer);
    statusMsgEl.textContent = message;
    statusMsgEl.className = `status-msg ${type}`;
    statusMsgEl.hidden = false;

    statusTimer = setTimeout(() => {
      statusMsgEl.hidden = true;
    }, durationMs);
  };
}

export function getSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function createActionButton(symbolOrLabel, title, className, action, isText = false) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = symbolOrLabel;
  btn.dataset.action = action;
  if (!isText) {
    btn.title = title;
    btn.setAttribute("aria-label", title);
  }
  return btn;
}

export function applyDateText(dateEl, lastTs, now) {
  if (typeof lastTs === "number") {
    dateEl.textContent = formatRelativeWithTime(lastTs, now);
    dateEl.title = `Dernière candidature : ${new Date(lastTs).toLocaleString("fr-FR")}`;
  } else {
    dateEl.textContent = "—";
    dateEl.removeAttribute("title");
  }
}
