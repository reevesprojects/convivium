// Convivium Custom Text, Edit Wizard & Custom Translation Column Injector
// Supports:
//   1. Creating a brand-new aligned work (#/import)
//   2. Editing an existing custom work (#/import?edit=<textId>)
//   3. Adding a custom translation column to any built-in work (#/import?for=<textId>)

import { StorageService } from "../services/storage.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { escapeHtml, escapeAttr, showToast } from "../services/utils.js";

export const ImportModal = {
  async render(containerEl, params = new URLSearchParams()) {
    const editId = params.get("edit") || "";
    const targetBuiltInId = params.get("for") || "";

    if (targetBuiltInId) {
      await this.renderAddColumnView(containerEl, targetBuiltInId);
      return;
    }

    const existingCustom = editId
      ? StorageService.getCustomTexts().find(t => t.id === editId)
      : null;

    const transEds = existingCustom
      ? (existingCustom.sourceEditions || []).filter(e => e.type === "translation")
      : [];
    const trans1Ed = transEds[0];
    const trans2Ed = transEds[1];

    const initSource = existingCustom
      ? (existingCustom.segments || []).map(s => s.source).join("\n")
      : "";
    const initTrans1 = existingCustom && trans1Ed
      ? (existingCustom.segments || []).map(s => s.translations?.[trans1Ed.id] || "").join("\n")
      : "";
    const initTrans2 = existingCustom && trans2Ed
      ? (existingCustom.segments || []).map(s => s.translations?.[trans2Ed.id] || "").join("\n")
      : "";

    const manifestWorks = CorpusLoader.getManifest().filter(t => !t.isCustom);

    containerEl.innerHTML = `
      <div style="max-width: 940px; margin: 0 auto;">
        <div class="section-header" style="flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <h2 class="section-title">${existingCustom ? "✏️ Edit Custom Text" : "➕ Import Custom Text &amp; Translations"}</h2>
            <p style="color: var(--text-secondary); font-size: 0.95rem; margin-top: 0.25rem;">
              Align your own source passages and translations, or add a personal translation column to any built-in work.
            </p>
          </div>
          <a href="#/catalog" class="btn btn-secondary btn-sm">&larr; Back to Catalog</a>
        </div>

        <!-- Quick Switch: Add Translation Column to Existing Work -->
        ${!existingCustom ? `
          <div class="card" style="margin-bottom: 1.5rem; padding: 1rem 1.25rem; background-color: var(--accent-surface);">
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem;">
              <div>
                <strong style="font-size: 0.95rem;">✍️ Translating one of Convivium's ${manifestWorks.length} built-in works?</strong>
                <div style="font-size: 0.82rem; color: var(--text-secondary);">Compare your own seminar or personal translation directly alongside Emily Wilson, Robert Fagles, Lattimore, and others.</div>
              </div>
              <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <select id="quick-column-work-select" class="arena-select" style="max-width: 240px;">
                  ${manifestWorks.map(w => `<option value="${escapeAttr(w.id)}">${escapeHtml(w.title)}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-primary btn-sm" id="btn-go-add-column">Add Column &raquo;</button>
              </div>
            </div>
          </div>
        ` : ""}

        <div class="card" style="margin-bottom: 2rem;">
          <form id="import-form">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
              <div>
                <label for="import-title" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Work Title (English)</label>
                <input type="text" id="import-title" required value="${escapeAttr(existingCustom?.title || "")}" placeholder="e.g. Oedipus Rex" class="filter-search-input" style="width: 100%;" />
              </div>
              <div>
                <label for="import-orig-title" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Original Title</label>
                <input type="text" id="import-orig-title" value="${escapeAttr(existingCustom?.originalTitle || "")}" placeholder="e.g. Οἰδίπους Τύραννος" class="filter-search-input" style="width: 100%;" />
              </div>
              <div>
                <label for="import-author" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Author</label>
                <input type="text" id="import-author" required value="${escapeAttr(existingCustom?.author || existingCustom?.authorId || "")}" placeholder="e.g. Sophocles" class="filter-search-input" style="width: 100%;" />
              </div>
              <div>
                <label for="import-language" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Language</label>
                <select id="import-language" class="filter-search-input" style="width: 100%;">
                  ${["Ancient Greek", "Latin", "Biblical Hebrew", "Sanskrit", "Classical Chinese", "Classical Persian", "Old English", "Middle English", "Italian", "French", "Spanish", "German", "Russian", "Other"]
                    .map(l => `<option value="${escapeAttr(l)}" ${existingCustom?.language === l ? "selected" : ""}>${escapeHtml(l)}</option>`).join("")}
                </select>
              </div>
              <div>
                <label for="import-format" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Format</label>
                <select id="import-format" class="filter-search-input" style="width: 100%;">
                  <option value="Verse" ${(existingCustom?.format || "Verse").includes("Verse") ? "selected" : ""}>Verse</option>
                  <option value="Prose" ${(existingCustom?.format || "").includes("Prose") ? "selected" : ""}>Prose</option>
                </select>
              </div>
              <div>
                <label for="import-date" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Composition Date</label>
                <input type="text" id="import-date" value="${escapeAttr(existingCustom?.date || "429 BCE")}" placeholder="e.g. 429 BCE" class="filter-search-input" style="width: 100%;" />
              </div>
            </div>

            <!-- Alignment Inputs -->
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; margin-bottom: 1.5rem;">
              <div>
                <label for="import-source-lines" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">
                  Source Text Segments (1 line per segment)
                </label>
                <textarea 
                  id="import-source-lines" 
                  required 
                  class="user-note-area" 
                  style="min-height: 220px; font-family: var(--font-serif-cormorant); font-size: 1.1rem;"
                  placeholder="ὦ τέκνα, Κάδμου τοῦ πάλαι νέα τροφή,&#10;τίνας ποθ᾽ ἕδρας τάσδε μοι θοάζετε"
                ></textarea>
              </div>

              <div>
                <label for="import-trans1-lines" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">
                  Translation 1 — Translator:
                  <input type="text" id="import-trans1-name" value="${escapeAttr(trans1Ed?.name || "")}" placeholder="e.g. Robert Bagg (1982)" style="padding: 2px 6px; font-size: 0.8rem; border: 1px solid var(--border-subtle); border-radius: 4px; background: var(--bg-primary);" />
                </label>
                <textarea 
                  id="import-trans1-lines" 
                  required 
                  class="user-note-area" 
                  style="min-height: 220px; font-family: var(--font-serif-cormorant); font-size: 1.1rem;"
                  placeholder="My children, latest brood of ancient Cadmus,&#10;what is the meaning of this sitting here,"
                ></textarea>
              </div>
            </div>

            <!-- Optional Second Translation -->
            <div style="border: 1px dashed var(--border-subtle); border-radius: var(--radius-md); padding: 1rem; margin-bottom: 1.5rem;">
              <div style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 0.75rem;">
                ➕ Optional Second Translation
              </div>
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1.25rem;">
                <div>
                  <label for="import-trans2-name" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Translator 2 Name (optional)</label>
                  <input type="text" id="import-trans2-name" value="${escapeAttr(trans2Ed?.name || "")}" placeholder="e.g. Sir Richard Jebb" class="filter-search-input" style="width: 100%;" />
                </div>
                <div>
                  <label for="import-trans2-lines" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Translation 2 Lines (1 per segment)</label>
                  <textarea 
                    id="import-trans2-lines" 
                    class="user-note-area" 
                    style="min-height: 120px; font-family: var(--font-serif-cormorant); font-size: 1.1rem;"
                    placeholder="Leave blank to skip second translation..."
                  ></textarea>
                </div>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-load-sample-import">
                <span>🪄</span> Load Example Data
              </button>
              <button type="submit" class="btn btn-primary">
                <span>💾</span> ${existingCustom ? "Save Updated Alignment" : "Align &amp; Save to Library"}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    // Populate textareas safely via .value
    containerEl.querySelector("#import-source-lines").value = initSource;
    containerEl.querySelector("#import-trans1-lines").value = initTrans1;
    containerEl.querySelector("#import-trans2-lines").value = initTrans2;

    containerEl.querySelector("#btn-go-add-column")?.addEventListener("click", () => {
      const target = containerEl.querySelector("#quick-column-work-select")?.value;
      if (target) window.location.hash = `#/import?for=${encodeURIComponent(target)}`;
    });

    containerEl.querySelector("#btn-load-sample-import").addEventListener("click", () => {
      containerEl.querySelector("#import-title").value = "Oedipus Rex (Opening)";
      containerEl.querySelector("#import-orig-title").value = "Οἰδίπους Τύραννος";
      containerEl.querySelector("#import-author").value = "Sophocles";
      containerEl.querySelector("#import-language").value = "Ancient Greek";
      containerEl.querySelector("#import-format").value = "Verse";
      containerEl.querySelector("#import-date").value = "c. 429 BCE";
      containerEl.querySelector("#import-trans1-name").value = "Robert Bagg (1982)";
      containerEl.querySelector("#import-source-lines").value =
`ὦ τέκνα, Κάδμου τοῦ πάλαι νέα τροφή,
τίνας ποθ᾽ ἕδρας τάσδε μοι θοάζετε
ἱκτηρίοις κλάδοισιν ἐξεστεμμένοι;
πόλις δ᾽ ὁμοῦ μὲν θυμιαμάτων γέμει,
ὁμοῦ δὲ παιάνων τε καὶ στεναγμάτων:`;
      containerEl.querySelector("#import-trans1-lines").value =
`My children, newest generation of old Cadmus,
why do you sit before me in this posture of prayer,
wreathed with suppliant branches?
The city is heavy with incense smoke,
and at the same time echoes with hymns and cries of sorrow.`;
      containerEl.querySelector("#import-trans2-name").value = "Sir Richard Jebb (1887)";
      containerEl.querySelector("#import-trans2-lines").value =
`My children, latest-born to ancient Cadmus,
why sit ye thus before me,
crowned with suppliant boughs?
The city reeks with incense,
rings with prayers for health and cries of woe.`;
    });

    containerEl.querySelector("#import-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = containerEl.querySelector("#import-title").value.trim();
      const origTitle = containerEl.querySelector("#import-orig-title").value.trim();
      const author = containerEl.querySelector("#import-author").value.trim();
      const language = containerEl.querySelector("#import-language").value;
      const format = containerEl.querySelector("#import-format").value;
      const date = containerEl.querySelector("#import-date").value.trim() || "Classical Era";
      const transName = containerEl.querySelector("#import-trans1-name").value.trim() || "User Translation";
      const trans2Name = containerEl.querySelector("#import-trans2-name").value.trim();
      const sourceLines = containerEl.querySelector("#import-source-lines").value.split("\n").map(l => l.trim()).filter(Boolean);
      const transLines = containerEl.querySelector("#import-trans1-lines").value.split("\n").map(l => l.trim()).filter(Boolean);
      const trans2Lines = containerEl.querySelector("#import-trans2-lines").value.split("\n").map(l => l.trim()).filter(Boolean);
      const hasSecond = Boolean(trans2Name && trans2Lines.length > 0);

      const id = existingCustom
        ? existingCustom.id
        : "custom-" + title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now();

      const segments = sourceLines.map((src, index) => {
        const translations = { "trans-1": transLines[index] || "" };
        if (hasSecond) translations["trans-2"] = trans2Lines[index] || "";
        return {
          ref: `1.${index + 1}`,
          lineNum: index + 1,
          source: src,
          literal: "",
          translations
        };
      });

      const sourceEditions = [
        { id: "source", name: `Original (${language})`, year: date, type: "source", format },
        { id: "trans-1", name: transName, year: "Custom", type: "translation", format }
      ];
      if (hasSecond) {
        sourceEditions.push({ id: "trans-2", name: trans2Name, year: "Custom", type: "translation", format });
      }

      const savedText = {
        id,
        isCustom: true,
        title,
        originalTitle: origTitle || title,
        author,
        authorId: author.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        language,
        date,
        format,
        genre: "Custom Aligned Text",
        description: `Custom aligned translation of ${title} by ${author}.`,
        passageRef: `Segments 1–${segments.length}`,
        commentaryCount: 0,
        tags: ["Custom", "Facing Text", format],
        sourceEditions,
        segments
      };

      StorageService.saveCustomText(savedText);
      showToast(`Saved "${title}" to your library`, "success");
      window.location.hash = `#/compare/${encodeURIComponent(id)}`;
    });
  },

  async renderAddColumnView(containerEl, textId) {
    containerEl.innerHTML = `<div class="studio-loading"><div>Loading source segments…</div></div>`;
    const text = await CorpusLoader.loadTextById(textId);
    if (!text) {
      containerEl.innerHTML = `<div style="padding: 2rem; text-align: center;">Work not found. <a href="#/import">Back to Import</a></div>`;
      return;
    }

    const segments = text.segments || [];
    containerEl.innerHTML = `
      <div style="max-width: 960px; margin: 0 auto;">
        <div class="section-header" style="flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <h2 class="section-title">✍️ Add Your Translation Column — ${escapeHtml(text.title)}</h2>
            <p style="color: var(--text-secondary); font-size: 0.92rem; margin-top: 0.25rem;">
              Enter your rendering line-by-line against the ${segments.length} aligned segments of <em>${escapeHtml(text.originalTitle)}</em>.
            </p>
          </div>
          <a href="#/compare/${encodeURIComponent(text.id)}" class="btn btn-secondary btn-sm">&larr; Back to Studio</a>
        </div>

        <form id="custom-column-form" class="card">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1.25rem;">
            <div>
              <label for="col-translator-name" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Translator / Column Label</label>
              <input type="text" id="col-translator-name" required placeholder="e.g. My Seminar Draft (2026)" class="filter-search-input" style="width: 100%;" />
            </div>
            <div>
              <label for="col-year" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Year</label>
              <input type="text" id="col-year" value="${new Date().getFullYear()}" class="filter-search-input" style="width: 100%;" />
            </div>
            <div>
              <label for="col-format" style="font-weight: 600; font-size: 0.85rem; display: block; margin-bottom: 0.25rem;">Format / Meter Note</label>
              <input type="text" id="col-format" value="Verse" placeholder="e.g. Blank Verse / Prose" class="filter-search-input" style="width: 100%;" />
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.75rem; max-height: 520px; overflow-y: auto; padding-right: 0.25rem; margin-bottom: 1.5rem;">
            ${segments.map(seg => `
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.75rem; padding: 0.75rem; background: var(--bg-secondary); border-radius: var(--radius-md); border: 1px solid var(--border-subtle);">
                <div>
                  <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--text-muted); margin-bottom: 0.2rem;">
                    Segment ${escapeHtml(seg.ref)} (Line ${escapeHtml(seg.lineNum)})
                  </div>
                  <div style="font-family: var(--font-serif-cormorant); font-size: 1.08rem; font-weight: 600;">${escapeHtml(seg.source)}</div>
                  ${seg.literal ? `<div style="font-size: 0.78rem; color: var(--text-muted); font-style: italic; margin-top: 0.2rem;">${escapeHtml(seg.literal)}</div>` : ""}
                </div>
                <div>
                  <textarea 
                    class="user-note-area custom-seg-input" 
                    data-seg-ref="${escapeAttr(seg.ref)}" 
                    style="min-height: 68px; font-family: var(--font-serif-cormorant); font-size: 1.05rem;" 
                    placeholder="Enter your translation for ${escapeAttr(seg.ref)} (leave blank if unaligned)..."
                  ></textarea>
                </div>
              </div>
            `).join("")}
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 0.75rem;">
            <button type="submit" class="btn btn-primary">💾 Save Column &amp; Open in Studio</button>
          </div>
        </form>
      </div>
    `;

    containerEl.querySelector("#custom-column-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = containerEl.querySelector("#col-translator-name").value.trim();
      const year = containerEl.querySelector("#col-year").value.trim() || "Custom";
      const format = containerEl.querySelector("#col-format").value.trim() || "Custom";

      const linesByRef = {};
      let filledCount = 0;
      containerEl.querySelectorAll(".custom-seg-input").forEach(ta => {
        const val = ta.value.trim();
        if (val) {
          linesByRef[ta.dataset.segRef] = val;
          filledCount++;
        }
      });

      if (filledCount === 0) {
        showToast("Please translate at least one segment before saving.", "warning");
        return;
      }

      const colId = "user_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + "_" + Date.now().toString(36);
      StorageService.saveCustomColumn(text.id, {
        id: colId,
        name,
        year,
        format,
        linesByRef
      });

      const srcId = text.sourceEditions.find(ed => ed.type === "source")?.id || "greek";
      const firstTrans = text.sourceEditions.find(ed => ed.type === "translation")?.id || "";
      const editionsParam = [srcId, colId, firstTrans].filter(Boolean).join(",");

      showToast(`Added "${name}" (${filledCount} segments) to ${text.title}`, "success");
      window.location.hash = `#/compare/${encodeURIComponent(text.id)}?editions=${encodeURIComponent(editionsParam)}`;
    });
  }
};
