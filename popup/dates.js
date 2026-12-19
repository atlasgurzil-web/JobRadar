import { MAX_DAY_CLICKS_DAYS } from "./constants.js";

export const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
export const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric"
});
export const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCellKey(skillId, platformLabel) {
  return `${skillId}::${platformLabel}`;
}

export function getCellTimestampForDay(dayClicks, cellClicks, skillId, platformLabel, dayKey) {
  const key = getCellKey(skillId, platformLabel);
  const logged = dayClicks[dayKey]?.[key];
  if (typeof logged === "number") return logged;

  const latest = cellClicks[key];
  if (typeof latest === "number" && toDateKey(new Date(latest)) === dayKey) {
    return latest;
  }
  return null;
}

export function pruneOldDayClicks(dayClicks, now) {
  const keys = Object.keys(dayClicks);
  if (keys.length === 0) return false;

  const cutoffDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - MAX_DAY_CLICKS_DAYS
  );
  const cutoffKey = toDateKey(cutoffDate);
  let removed = false;

  for (const dayKey of keys) {
    if (dayKey < cutoffKey) {
      delete dayClicks[dayKey];
      removed = true;
    }
  }
  return removed;
}

export function formatTime(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function formatRelativeWithTime(timestampMs, now = new Date()) {
  const target = new Date(timestampMs);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  );
  const diffDays = Math.round((todayMidnight - targetMidnight) / 86400000);
  const timeStr = formatTime(target);

  if (diffDays === 0) return `Auj. ${timeStr}`;
  if (diffDays === 1) return `Hier ${timeStr}`;
  if (diffDays > 1) return `Il y a ${diffDays}j ${timeStr}`;
  return `${String(target.getDate()).padStart(2, "0")}/${String(target.getMonth() + 1).padStart(2, "0")} ${timeStr}`;
}
