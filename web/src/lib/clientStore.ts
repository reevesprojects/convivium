// Browser-side persistence for Personal Reading List, Study Notes, Bookmarks, Taste Profile & Audio

export interface ReadingListEntry {
  workId: string;
  workSlug: string;
  workTitle: string;
  editionId: string;
  editionName: string;
  year: string;
  isbn: string;
  modernity: number;
  poeticity: number;
  fidelity: number;
  concision: number;
  status: "want" | "reading" | "finished";
  updatedAt: string;
}

const READING_LIST_KEY = "convivium2_reading_list";
const NOTES_KEY = "convivium2_notes";
const THEME_KEY = "convivium2_theme";

function safeParse<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getReadingList(): ReadingListEntry[] {
  return safeParse<ReadingListEntry[]>(READING_LIST_KEY, []);
}

export function saveChosenEdition(entry: Omit<ReadingListEntry, "updatedAt" | "status"> & { status?: "want" | "reading" | "finished" }) {
  const list = getReadingList();
  const idx = list.findIndex((item) => item.workId === entry.workId);
  const next: ReadingListEntry = {
    ...entry,
    status: idx >= 0 ? list[idx].status : (entry.status || "want"),
    updatedAt: new Date().toISOString()
  };
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
  return list;
}

export function updateReadingStatus(workId: string, status: "want" | "reading" | "finished") {
  const list = getReadingList().map((item) =>
    item.workId === workId ? { ...item, status, updatedAt: new Date().toISOString() } : item
  );
  localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
  return list;
}

export function removeFromReadingList(workId: string) {
  const list = getReadingList().filter((item) => item.workId !== workId);
  localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
  return list;
}

export function computeTasteProfile(list: ReadingListEntry[] = getReadingList()) {
  if (!list.length) return null;
  const n = list.length;
  const modernity = Math.round(list.reduce((s, e) => s + e.modernity, 0) / n);
  const poeticity = Math.round(list.reduce((s, e) => s + e.poeticity, 0) / n);
  const fidelity = Math.round(list.reduce((s, e) => s + e.fidelity, 0) / n);
  const concision = Math.round(list.reduce((s, e) => s + e.concision, 0) / n);

  const traits: string[] = [];
  if (modernity >= 68) traits.push("crisp modern diction");
  else if (modernity <= 42) traits.push("classic historical cadence");
  else traits.push("balanced timeless English");
  if (poeticity >= 65) traits.push("rhythmic verse");
  else if (poeticity <= 40) traits.push("flowing prose");
  if (fidelity >= 72) traits.push("close fidelity to the original");

  return { modernity, poeticity, fidelity, concision, count: n, summary: `You gravitate toward ${traits.join(", ")}.` };
}

export function getUserNote(unitId: string): string {
  const notes = safeParse<Record<string, string>>(NOTES_KEY, {});
  return notes[unitId] || "";
}

export function saveUserNote(unitId: string, text: string) {
  const notes = safeParse<Record<string, string>>(NOTES_KEY, {});
  if (!text.trim()) delete notes[unitId];
  else notes[unitId] = text.trim();
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
}

export function applyTheme(theme: string) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

export function speakPassage(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const clean = text.replace(/\s*\/\s*/g, ", ").replace(/\s+/g, " ").trim();
  if (!clean) return false;
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = "en-US";
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
