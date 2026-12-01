// Convivium LocalStorage & Persistence Service

const SETTINGS_KEY = "convivium_settings";
const CUSTOM_TEXTS_KEY = "convivium_custom_texts";
const CUSTOM_COLUMNS_KEY = "convivium_custom_columns";
const NOTES_KEY = "convivium_user_notes";
const BOOKMARKS_KEY = "convivium_bookmarks";
const READING_LIST_KEY = "convivium_reading_list";

const DEFAULT_SETTINGS = {
  theme: "parchment", // "parchment" | "scholar-dark" | "athenian-obsidian" | "modern-light"
  fontFamily: "cormorant", // "cormorant" | "garamond" | "cardo" | "system-serif"
  fontSize: 18, // in pixels
  lineHeight: 1.7,
  syncScroll: true,
  showLiteralGloss: true,
  showLineNumbers: true,
  viewMode: "parallel", // "parallel" | "interlinear"
  pinnedOriginal: true,
  diffHighlight: false,
  dockedDrawer: false
};

export const StorageService = {
  getSettings() {
    try {
      const data = localStorage.getItem(SETTINGS_KEY);
      return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      console.error("Failed to load settings from localStorage", e);
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error("Failed to save settings", e);
    }
  },

  updateSetting(key, value) {
    const settings = this.getSettings();
    settings[key] = value;
    this.saveSettings(settings);
    return settings;
  },

  // ─── Custom Texts ────────────────────────────────────────────────────────
  getCustomTexts() {
    try {
      const data = localStorage.getItem(CUSTOM_TEXTS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error("Failed to load custom texts", e);
      return [];
    }
  },

  saveCustomText(customText) {
    try {
      const texts = this.getCustomTexts();
      const existingIdx = texts.findIndex(t => t.id === customText.id);
      if (existingIdx >= 0) {
        texts[existingIdx] = customText;
      } else {
        texts.push(customText);
      }
      localStorage.setItem(CUSTOM_TEXTS_KEY, JSON.stringify(texts));
      return true;
    } catch (e) {
      console.error("Failed to save custom text", e);
      return false;
    }
  },

  deleteCustomText(textId) {
    try {
      const texts = this.getCustomTexts().filter(t => t.id !== textId);
      localStorage.setItem(CUSTOM_TEXTS_KEY, JSON.stringify(texts));
      return true;
    } catch (e) {
      console.error("Failed to delete custom text", e);
      return false;
    }
  },

  // ─── Custom Translation Columns for Built-In Works ───────────────────────
  getAllCustomColumns() {
    try {
      const data = localStorage.getItem(CUSTOM_COLUMNS_KEY);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  },

  getCustomColumns(textId) {
    const all = this.getAllCustomColumns();
    return Array.isArray(all[textId]) ? all[textId] : [];
  },

  saveCustomColumn(textId, column) {
    try {
      const all = this.getAllCustomColumns();
      const list = Array.isArray(all[textId]) ? all[textId] : [];
      const idx = list.findIndex(c => c.id === column.id);
      if (idx >= 0) {
        list[idx] = column;
      } else {
        list.push(column);
      }
      all[textId] = list;
      localStorage.setItem(CUSTOM_COLUMNS_KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      console.error("Failed to save custom column", e);
      return false;
    }
  },

  deleteCustomColumn(textId, colId) {
    try {
      const all = this.getAllCustomColumns();
      if (!Array.isArray(all[textId])) return false;
      all[textId] = all[textId].filter(c => c.id !== colId);
      if (all[textId].length === 0) delete all[textId];
      localStorage.setItem(CUSTOM_COLUMNS_KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  },

  // ─── User Study Notes ────────────────────────────────────────────────────
  getUserNotes(textId, segmentRef) {
    try {
      const data = localStorage.getItem(NOTES_KEY);
      const notes = data ? JSON.parse(data) : {};
      const key = `${textId}:${segmentRef}`;
      return notes[key] || "";
    } catch (e) {
      return "";
    }
  },

  saveUserNote(textId, segmentRef, noteText) {
    try {
      const data = localStorage.getItem(NOTES_KEY);
      const notes = data ? JSON.parse(data) : {};
      const key = `${textId}:${segmentRef}`;
      if (!noteText || noteText.trim() === "") {
        delete notes[key];
      } else {
        notes[key] = noteText.trim();
      }
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
      return true;
    } catch (e) {
      console.error("Failed to save user note", e);
      return false;
    }
  },

  getAllNotes() {
    try {
      const data = localStorage.getItem(NOTES_KEY);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  },

  // ─── Bookmarks ───────────────────────────────────────────────────────────
  getBookmarks() {
    try {
      const data = localStorage.getItem(BOOKMARKS_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  },

  toggleBookmark(bookmark) {
    try {
      const list = this.getBookmarks();
      const idx = list.findIndex(b => b.textId === bookmark.textId && b.segmentRef === bookmark.segmentRef);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push({ ...bookmark, timestamp: new Date().toISOString() });
      }
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
      return idx < 0;
    } catch (e) {
      console.error("Failed to toggle bookmark", e);
      return false;
    }
  },

  removeBookmark(textId, segmentRef) {
    try {
      const list = this.getBookmarks().filter(b => !(b.textId === textId && b.segmentRef === segmentRef));
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  },

  isBookmarked(textId, segmentRef) {
    const list = this.getBookmarks();
    return list.some(b => b.textId === textId && b.segmentRef === segmentRef);
  },

  // ─── Translation Arena ELO Storage ──────────────────────────────────────
  ARENA_KEY: "convivium_arena_ratings",

  getArenaRatings() {
    try {
      const data = localStorage.getItem(this.ARENA_KEY);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  },

  getEditionRating(textId, editionId) {
    const all = this.getArenaRatings();
    const key = `${textId}:${editionId}`;
    return all[key] || { elo: 1200, wins: 0, losses: 0, matches: 0 };
  },

  recordArenaResult(textId, winnerId, loserId) {
    const all = this.getArenaRatings();
    const winKey = `${textId}:${winnerId}`;
    const loseKey = `${textId}:${loserId}`;

    const winner = all[winKey] || { elo: 1200, wins: 0, losses: 0, matches: 0 };
    const loser  = all[loseKey] || { elo: 1200, wins: 0, losses: 0, matches: 0 };

    const K = 32;
    const expectedW = 1 / (1 + Math.pow(10, (loser.elo - winner.elo) / 400));
    const expectedL = 1 - expectedW;
    winner.elo = Math.round(winner.elo + K * (1 - expectedW));
    loser.elo  = Math.round(loser.elo  + K * (0 - expectedL));

    winner.wins++;    winner.matches++;
    loser.losses++;   loser.matches++;

    all[winKey]  = winner;
    all[loseKey] = loser;

    try {
      localStorage.setItem(this.ARENA_KEY, JSON.stringify(all));
    } catch (e) {
      console.error("Failed to save arena ratings", e);
    }
    return { winner, loser };
  },

  resetArenaRatings() {
    try {
      localStorage.removeItem(this.ARENA_KEY);
    } catch (e) {}
  },

  // ─── Last Visited (Reading Progress) ─────────────────────────────────────
  LAST_VISITED_KEY: "convivium_last_visited",

  saveLastVisited(textId, segmentRef) {
    try {
      localStorage.setItem(this.LAST_VISITED_KEY, JSON.stringify({ textId, segmentRef, ts: Date.now() }));
    } catch (e) {}
  },

  getLastVisited() {
    try {
      const data = localStorage.getItem(this.LAST_VISITED_KEY);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return null;
    }
  },

  // ─── Personal Reading List (Chosen Editions) ─────────────────────────────
  getReadingList() {
    try {
      const data = localStorage.getItem(READING_LIST_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  },

  getChosenEdition(textId) {
    return this.getReadingList().find(item => item.textId === textId) || null;
  },

  setChosenEdition({ textId, textTitle, editionId, editionName, year = "", isbn = "", status = "want" }) {
    try {
      const list = this.getReadingList();
      const idx = list.findIndex(item => item.textId === textId);
      const entry = {
        textId,
        textTitle,
        editionId,
        editionName,
        year,
        isbn,
        status: idx >= 0 ? (list[idx].status || status) : status,
        updatedAt: new Date().toISOString()
      };
      if (idx >= 0) list[idx] = entry;
      else list.unshift(entry);
      localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
      return entry;
    } catch (e) {
      console.error("Failed to save reading list entry", e);
      return null;
    }
  },

  updateReadingStatus(textId, status) {
    try {
      const list = this.getReadingList();
      const idx = list.findIndex(item => item.textId === textId);
      if (idx < 0) return false;
      list[idx].status = status;
      list[idx].updatedAt = new Date().toISOString();
      localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  },

  removeFromReadingList(textId) {
    try {
      const list = this.getReadingList().filter(item => item.textId !== textId);
      localStorage.setItem(READING_LIST_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  },

  // ─── Data Export / Import Backup ─────────────────────────────────────────
  exportUserData() {
    return {
      app: "Convivium",
      version: 4,
      exportedAt: new Date().toISOString(),
      settings: this.getSettings(),
      customTexts: this.getCustomTexts(),
      customColumns: this.getAllCustomColumns(),
      notes: this.getAllNotes(),
      bookmarks: this.getBookmarks(),
      readingList: this.getReadingList(),
      arenaRatings: this.getArenaRatings()
    };
  },

  importUserData(payload) {
    if (!payload || typeof payload !== "object") return false;
    try {
      if (payload.settings) this.saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
      if (Array.isArray(payload.customTexts)) {
        localStorage.setItem(CUSTOM_TEXTS_KEY, JSON.stringify(payload.customTexts));
      }
      if (payload.customColumns && typeof payload.customColumns === "object") {
        localStorage.setItem(CUSTOM_COLUMNS_KEY, JSON.stringify(payload.customColumns));
      }
      if (payload.notes && typeof payload.notes === "object") {
        localStorage.setItem(NOTES_KEY, JSON.stringify(payload.notes));
      }
      if (Array.isArray(payload.bookmarks)) {
        localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(payload.bookmarks));
      }
      if (Array.isArray(payload.readingList)) {
        localStorage.setItem(READING_LIST_KEY, JSON.stringify(payload.readingList));
      }
      if (payload.arenaRatings && typeof payload.arenaRatings === "object") {
        localStorage.setItem(this.ARENA_KEY, JSON.stringify(payload.arenaRatings));
      }
      return true;
    } catch (e) {
      console.error("Failed to import user data", e);
      return false;
    }
  },

  exportStudyNotesMarkdown(manifest = []) {
    const notes = this.getAllNotes();
    const bookmarks = this.getBookmarks();
    const titleById = new Map(manifest.map(t => [t.id, t.title]));

    const lines = [
      `# Convivium Study Notes & Bookmarks`,
      `_Exported ${new Date().toLocaleString()}_`,
      ""
    ];

    const noteEntries = Object.entries(notes);
    if (noteEntries.length > 0) {
      lines.push("## Personal Study Notes", "");
      for (const [key, content] of noteEntries) {
        const [textId, ...refParts] = key.split(":");
        const ref = refParts.join(":");
        const title = titleById.get(textId) || textId;
        lines.push(`### ${title} (${ref})`, "", content, "");
      }
    }

    if (bookmarks.length > 0) {
      lines.push("## Bookmarked Passages", "");
      for (const b of bookmarks) {
        lines.push(`- **${b.textTitle || b.textId}** — \`${b.segmentRef}\` (saved ${new Date(b.timestamp).toLocaleDateString()})`);
      }
      lines.push("");
    }

    return lines.join("\n");
  }
};
