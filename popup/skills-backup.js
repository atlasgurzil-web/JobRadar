import { STORAGE_KEYS, MAX_IMPORT_FILE_BYTES } from "./constants.js";
import { toDateKey } from "./dates.js";

export function buildSkillsBackupFilename(date = new Date()) {
  return `skills-backup-${toDateKey(date)}.json`;
}

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function extractCleanSkill(entry) {
  if (!isPlainObject(entry)) return null;
  if (typeof entry.id !== "string" || typeof entry.name !== "string") return null;
  const id = entry.id.trim();
  const name = entry.name.trim();
  if (!id || !name) return null;
  return { id, name };
}

export function validateAndDedupeImportedSkills(parsed) {
  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      error: "le JSON doit être un tableau d'objets { id, name }."
    };
  }

  if (parsed.length === 0) {
    return { ok: true, items: [], fileDuplicates: 0, empty: true };
  }

  const items = [];
  const seenIds = new Set();
  const seenNames = new Set();
  let fileDuplicates = 0;

  for (let i = 0; i < parsed.length; i += 1) {
    const entry = parsed[i];
    if (!isPlainObject(entry)) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (objet { id, name } attendu).`
      };
    }

    const keys = Object.keys(entry);
    if (
      keys.length !== 2 ||
      !Object.prototype.hasOwnProperty.call(entry, "id") ||
      !Object.prototype.hasOwnProperty.call(entry, "name")
    ) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (clés strictes id et name attendues).`
      };
    }

    const clean = extractCleanSkill(entry);
    if (!clean) {
      return {
        ok: false,
        error: `entrée #${i + 1} invalide (id et name doivent être des textes non vides).`
      };
    }

    const normalizedName = clean.name.toLowerCase();
    if (seenIds.has(clean.id) || seenNames.has(normalizedName)) {
      fileDuplicates += 1;
      continue;
    }

    seenIds.add(clean.id);
    seenNames.add(normalizedName);
    items.push(clean);
  }

  return { ok: true, items, fileDuplicates, empty: false };
}

export function mergeSkillsLists(existingList, importedItems) {
  const existingIds = new Set();
  const existingNames = new Set();

  for (const item of existingList) {
    const clean = extractCleanSkill(item);
    if (!clean) continue;
    existingIds.add(clean.id);
    existingNames.add(clean.name.toLowerCase());
  }

  const additions = [];
  let existingDuplicates = 0;

  for (const item of importedItems) {
    const normalizedName = item.name.toLowerCase();
    if (existingIds.has(item.id) || existingNames.has(normalizedName)) {
      existingDuplicates += 1;
      continue;
    }

    existingIds.add(item.id);
    existingNames.add(normalizedName);
    additions.push(item);
  }

  return {
    merged: [...existingList, ...additions],
    addedCount: additions.length,
    existingDuplicates
  };
}

export function createSkillsBackupController(state, { render, showStatus }) {
  async function exportSkillsToJson() {
    try {
      const data = await chrome.storage.local.get([STORAGE_KEYS.SKILLS]);
      const source = Array.isArray(data[STORAGE_KEYS.SKILLS])
        ? data[STORAGE_KEYS.SKILLS]
        : state.skills;
      const cleanSkills = source.map(extractCleanSkill).filter(Boolean);
      const json = JSON.stringify(cleanSkills, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const filename = buildSkillsBackupFilename();

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      const label = cleanSkills.length > 1 ? "skills exportés" : "skill exporté";
      showStatus(`${cleanSkills.length} ${label} (${filename}).`, "success", 5000);
    } catch {
      showStatus("Impossible d'exporter la liste de skills.", "error", 5000);
    }
  }

  async function importSkillsFromFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      showStatus("Import annulé : fichier trop volumineux (max 1 Mo).", "error", 5000);
      return;
    }

    let parsed;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch {
      showStatus("Import annulé : fichier JSON illisible ou invalide.", "error", 5000);
      return;
    }

    const validation = validateAndDedupeImportedSkills(parsed);
    if (!validation.ok) {
      showStatus(`Import annulé : ${validation.error}`, "error", 5000);
      return;
    }

    if (validation.empty) {
      showStatus("Aucun skill à importer : le fichier JSON est vide.", "info", 5000);
      return;
    }

    try {
      const data = await chrome.storage.local.get([STORAGE_KEYS.SKILLS]);
      const currentSkills = Array.isArray(data[STORAGE_KEYS.SKILLS])
        ? data[STORAGE_KEYS.SKILLS]
        : state.skills;
      const { merged, addedCount, existingDuplicates } = mergeSkillsLists(
        currentSkills,
        validation.items
      );
      const skippedTotal = validation.fileDuplicates + existingDuplicates;
      const dupLabel = skippedTotal > 1 ? "doublons ignorés" : "doublon ignoré";

      if (addedCount === 0) {
        showStatus(`Aucun nouveau skill importé (${skippedTotal} ${dupLabel}).`, "info", 5000);
        return;
      }

      await chrome.storage.local.set({ [STORAGE_KEYS.SKILLS]: merged });
      state.skills = merged;
      render();

      const addedLabel = addedCount > 1 ? "skills importés" : "skill importé";
      const dupSuffix = skippedTotal > 0 ? ` (${skippedTotal} ${dupLabel})` : "";
      showStatus(`${addedCount} ${addedLabel}${dupSuffix}.`, "success", 5000);
    } catch {
      showStatus(
        "Import annulé : impossible d'enregistrer dans le stockage local.",
        "error",
        5000
      );
    }
  }

  return { exportSkillsToJson, importSkillsFromFile };
}
