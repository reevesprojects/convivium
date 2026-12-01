// Convivium Scholarly Commentary Drawer Component
// Single-instance accessible slide-out / dockable inspector with Prev/Next verse stepping, bookmarks, and citation link copy.

import { StorageService } from "../services/storage.js";
import { ScansionService } from "../services/scansion.js";
import { escapeHtml, escapeAttr, formatPoeticLines, getLanguageMeta, showToast, copyToClipboard } from "../services/utils.js";
import { buildStudioHash } from "../services/studioHelpers.js";

export const CommentaryDrawer = {
  activeText: null,
  activeSegment: null,
  onNavigateSegment: null, // Optional callback from ParallelView / InterlinearView
  drawerEl: null,
  backdropEl: null,
  lastFocusedEl: null,

  init() {
    if (!document.getElementById("commentary-drawer-root")) {
      const root = document.createElement("div");
      root.id = "commentary-drawer-root";
      root.innerHTML = `
        <div class="drawer-backdrop" id="drawer-backdrop"></div>
        <aside class="commentary-drawer" id="commentary-drawer" role="dialog" aria-modal="true" aria-hidden="true" aria-labelledby="drawer-header-text">
          <div class="drawer-header">
            <div class="drawer-title">
              <span aria-hidden="true">📜</span>
              <span id="drawer-header-text">Commentary &amp; Notes</span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.25rem;">
              <button class="btn btn-ghost btn-sm" id="btn-dock-drawer" title="Dock panel side-by-side on wide screens" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                📌 Dock
              </button>
              <button class="btn-icon" id="btn-close-drawer" aria-label="Close Commentary Drawer (Esc)" title="Close Drawer (Esc)">✕</button>
            </div>
          </div>
          <div class="drawer-nav-bar" id="drawer-nav-bar"></div>
          <div class="drawer-content" id="drawer-body"></div>
        </aside>
      `;
      document.body.appendChild(root);

      this.drawerEl = document.getElementById("commentary-drawer");
      this.backdropEl = document.getElementById("drawer-backdrop");

      this.backdropEl.addEventListener("click", () => this.close());
      document.getElementById("btn-close-drawer").addEventListener("click", () => this.close());
      document.getElementById("btn-dock-drawer").addEventListener("click", () => {
        const current = StorageService.getSettings().dockedDrawer;
        StorageService.updateSetting("dockedDrawer", !current);
        this.applyDockState();
        showToast(!current ? "Commentary panel docked for wide screens" : "Commentary panel switched to overlay", "info");
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen()) {
          this.close();
        }
      });
    } else {
      this.drawerEl = document.getElementById("commentary-drawer");
      this.backdropEl = document.getElementById("drawer-backdrop");
    }
  },

  applyDockState() {
    if (!this.drawerEl || !this.backdropEl) return;
    const isDocked = Boolean(StorageService.getSettings().dockedDrawer) && window.innerWidth >= 1440;
    const dockBtn = document.getElementById("btn-dock-drawer");
    if (dockBtn) {
      const prefDocked = Boolean(StorageService.getSettings().dockedDrawer);
      dockBtn.textContent = prefDocked ? "📌 Docked" : "📌 Dock";
      dockBtn.classList.toggle("active", prefDocked);
    }

    if (this.isOpen() && isDocked) {
      this.drawerEl.classList.add("docked");
      this.drawerEl.setAttribute("aria-modal", "false");
      this.backdropEl.classList.add("docked-hidden");
      document.body.classList.add("drawer-docked");
    } else {
      this.drawerEl.classList.remove("docked");
      this.drawerEl.setAttribute("aria-modal", "true");
      this.backdropEl.classList.remove("docked-hidden");
      document.body.classList.remove("drawer-docked");
    }
  },

  isOpen() {
    return Boolean(this.drawerEl && this.drawerEl.classList.contains("open"));
  },

  open(text, segmentRef, options = {}) {
    this.init();
    if (!this.isOpen()) {
      this.lastFocusedEl = document.activeElement;
    }

    this.activeText = text;
    if (options.onNavigateSegment !== undefined) {
      this.onNavigateSegment = options.onNavigateSegment;
    }

    const segments = text?.segments || [];
    const segIdx = segments.findIndex(s => s.ref === segmentRef);
    this.activeSegment = segIdx >= 0 ? segments[segIdx] : null;
    if (!this.activeSegment) return;

    const prevSeg = segIdx > 0 ? segments[segIdx - 1] : null;
    const nextSeg = segIdx < segments.length - 1 ? segments[segIdx + 1] : null;

    const drawerBody = document.getElementById("drawer-body");
    const drawerHeader = document.getElementById("drawer-header-text");
    const drawerNav = document.getElementById("drawer-nav-bar");
    const userNote = StorageService.getUserNotes(text.id, segmentRef);
    const isBookmarked = StorageService.isBookmarked(text.id, segmentRef);
    const langMeta = getLanguageMeta(text.language);
    const scansionObj = ScansionService.renderSegmentScansion(this.activeSegment, text);

    drawerHeader.textContent = `${text.title} — Line ${this.activeSegment.lineNum} (${segmentRef})`;

    // Render top quick-action bar (Prev/Next verse, Bookmark, Share Link)
    drawerNav.innerHTML = `
      <div style="display: flex; align-items: center; gap: 0.35rem;">
        <button class="btn btn-secondary btn-sm" id="drawer-prev-seg" ${!prevSeg ? "disabled" : ""} title="${prevSeg ? "Previous: " + escapeAttr(prevSeg.ref) : "First segment"}">
          &lsaquo; Prev
        </button>
        <button class="btn btn-secondary btn-sm" id="drawer-next-seg" ${!nextSeg ? "disabled" : ""} title="${nextSeg ? "Next: " + escapeAttr(nextSeg.ref) : "Last segment"}">
          Next &rsaquo;
        </button>
      </div>
      <div style="display: flex; align-items: center; gap: 0.35rem;">
        <button class="btn btn-ghost btn-sm" id="drawer-bookmark-btn" title="Bookmark this passage">
          ${isBookmarked ? "⭐ Saved" : "☆ Bookmark"}
        </button>
        <button class="btn btn-ghost btn-sm" id="drawer-share-btn" title="Copy direct link to this verse">
          🔗 Cite / Link
        </button>
      </div>
    `;

    drawerBody.innerHTML = `
      <!-- Source Reference Section -->
      <div class="drawer-section">
        <span class="drawer-section-title">Original Text (${escapeHtml(text.language)})</span>
        <div lang="${langMeta.bcp47}" dir="${langMeta.dir}" style="font-family: var(--user-font-family); font-size: 1.35rem; font-weight: 700; color: var(--text-primary); line-height: 1.45;">
          ${formatPoeticLines(this.activeSegment.source)}
        </div>
        ${this.activeSegment.literal ? `
          <div style="font-size: 0.9rem; color: var(--text-muted); font-style: italic; margin-top: 0.25rem;">
            <strong>Literal:</strong> ${formatPoeticLines(this.activeSegment.literal)}
          </div>
        ` : ""}
      </div>

      <!-- Meter & Scansion Analysis (only shown when verified scansion or meter schema exists) -->
      ${scansionObj ? `
        <div class="drawer-section">
          <span class="drawer-section-title">⚡ ${scansionObj.isExact ? "Line Scansion" : "Metrical Schema"}</span>
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.85rem 1rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.35rem;">
              <span class="pill pill-verse" style="font-weight: 700;">${escapeHtml(scansionObj.label)}</span>
              <span style="font-size: 0.75rem; color: var(--text-muted);">– Long • ⏑ Short • ‖ Caesura</span>
            </div>
            <div class="scansion-display" style="font-family: var(--font-mono, monospace); font-size: 1.02rem; letter-spacing: 0.06em; color: var(--accent-primary); padding: 0.35rem 0;">
              ${scansionObj.html}
            </div>
            ${scansionObj.description ? `<div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">${escapeHtml(scansionObj.description)}</div>` : ""}
          </div>
        </div>
      ` : ""}

      <!-- Apparatus Criticus & Manuscript Variants -->
      ${this.activeSegment.variants && this.activeSegment.variants.length > 0 ? `
        <div class="drawer-section">
          <span class="drawer-section-title">🏛️ Apparatus Criticus &amp; Variant Readings</span>
          <div class="apparatus-list" style="display: flex; flex-direction: column; gap: 0.75rem;">
            ${this.activeSegment.variants.map(v => `
              <div class="apparatus-item" style="background-color: var(--bg-surface); border-left: 3px solid var(--accent-gold); border-top: 1px solid var(--border-subtle); border-right: 1px solid var(--border-subtle); border-bottom: 1px solid var(--border-subtle); border-radius: 0 var(--radius-md) var(--radius-md) 0; padding: 0.85rem 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
                  <strong style="font-family: var(--user-font-family); font-size: 1.15rem; color: var(--text-primary);">${escapeHtml(v.reading)}</strong>
                  <span class="pill pill-gold" style="font-size: 0.7rem;">${escapeHtml(v.source)}</span>
                </div>
                <div style="font-size: 0.88rem; color: var(--text-secondary); margin-bottom: 0.25rem;">
                  <em>Meaning:</em> ${escapeHtml(v.meaning)}
                </div>
                ${v.editorialNote ? `
                  <div style="font-size: 0.82rem; color: var(--text-muted); line-height: 1.4;">
                    <strong>Editorial Note:</strong> ${escapeHtml(v.editorialNote)}
                  </div>
                ` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <!-- Scholarly Commentary Note -->
      ${this.activeSegment.notes ? `
        <div class="drawer-section">
          <span class="drawer-section-title">Scholarly Commentary &amp; Context</span>
          <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1rem; font-size: 0.92rem; line-height: 1.6; color: var(--text-secondary);">
            ${escapeHtml(this.activeSegment.notes)}
          </div>
        </div>
      ` : ""}

      <!-- Lexicon & Vocabulary Breakdown -->
      ${this.activeSegment.vocab && this.activeSegment.vocab.length > 0 ? `
        <div class="drawer-section">
          <span class="drawer-section-title">Lexicon &amp; Grammatical Analysis</span>
          <div class="vocab-list">
            ${this.activeSegment.vocab.map(v => {
              const safeLink = v.link && /^https?:\/\//i.test(v.link) ? escapeAttr(v.link) : "";
              return `
                <div class="vocab-item">
                  <div class="vocab-word-row">
                    <span class="vocab-word" lang="${langMeta.bcp47}">${escapeHtml(v.word)}</span>
                    ${safeLink ? `
                      <a href="${safeLink}" target="_blank" rel="noopener noreferrer" class="pill pill-gold" style="text-decoration: none; font-size: 0.65rem;">
                        Logeion / Lexicon ↗
                      </a>
                    ` : ""}
                  </div>
                  <div class="vocab-lemma">Lemma: <strong>${escapeHtml(v.lemma)}</strong></div>
                  <div class="vocab-meaning">${escapeHtml(v.meaning)}</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}

      <!-- Translations Comparison Matrix -->
      <div class="drawer-section">
        <span class="drawer-section-title">All Renderings (${Object.keys(this.activeSegment.translations || {}).length})</span>
        <div style="display: flex; flex-direction: column; gap: 0.5rem;">
          ${Object.entries(this.activeSegment.translations || {}).map(([edId, line]) => {
            const ed = text.sourceEditions?.find(e => e.id === edId);
            return `
              <div style="padding: 0.6rem 0.8rem; background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm);">
                <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); margin-bottom: 0.2rem; text-transform: uppercase;">
                  ${escapeHtml(ed ? ed.name : edId)}
                </div>
                <div style="font-family: var(--user-font-family); font-size: 1.05rem; line-height: 1.45;">
                  ${formatPoeticLines(line)}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <!-- Personal Scholar Note -->
      <div class="drawer-section">
        <label for="user-note-input" class="drawer-section-title">Personal Study Note (Auto-saved)</label>
        <textarea
          class="user-note-area"
          id="user-note-input"
          placeholder="Type your personal observations, translation ideas, or reading notes here..."
        ></textarea>
        <div style="display: flex; justify-content: flex-end; margin-top: 0.25rem;">
          <span id="note-save-status" style="font-size: 0.75rem; color: var(--text-muted);">
            ${userNote ? "Saved to local storage" : ""}
          </span>
        </div>
      </div>

      <!-- Quick External Library Portal Link -->
      <div class="drawer-section" style="padding-top: 0.5rem; border-top: 1px dashed var(--border-subtle);">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 0.8rem; color: var(--text-muted);">Want full bibliographic info &amp; editions?</span>
          <a href="#/texts/${encodeURIComponent(text.id)}" class="btn btn-ghost btn-sm" style="font-size: 0.78rem;">
            <span>🌐</span> Editions &amp; Sources ↗
          </a>
        </div>
      </div>
    `;

    // Safely assign textarea value without HTML injection
    const noteInput = document.getElementById("user-note-input");
    const saveStatus = document.getElementById("note-save-status");
    noteInput.value = userNote;

    let saveTimeout = null;
    noteInput.addEventListener("input", (e) => {
      saveStatus.textContent = "Typing...";
      clearTimeout(saveTimeout);
      saveTimeout = setTimeout(() => {
        StorageService.saveUserNote(text.id, segmentRef, e.target.value);
        saveStatus.textContent = "Saved to local storage ✓";
      }, 400);
    });

    // Prev / Next navigation
    document.getElementById("drawer-prev-seg")?.addEventListener("click", () => {
      if (!prevSeg) return;
      if (this.onNavigateSegment) this.onNavigateSegment(prevSeg.ref);
      else this.open(text, prevSeg.ref);
    });

    document.getElementById("drawer-next-seg")?.addEventListener("click", () => {
      if (!nextSeg) return;
      if (this.onNavigateSegment) this.onNavigateSegment(nextSeg.ref);
      else this.open(text, nextSeg.ref);
    });

    // Bookmark button
    const bkmBtn = document.getElementById("drawer-bookmark-btn");
    bkmBtn?.addEventListener("click", () => {
      const saved = StorageService.toggleBookmark({
        textId: text.id,
        textTitle: text.title,
        segmentRef
      });
      bkmBtn.textContent = saved ? "⭐ Saved" : "☆ Bookmark";
      // Update any visible row bookmark icon in the studio
      document.querySelectorAll(`.btn-bookmark[data-ref="${CSS.escape(segmentRef)}"]`).forEach(el => {
        el.textContent = saved ? "⭐" : "☆";
      });
      showToast(saved ? `Bookmarked ${text.title} (${segmentRef})` : "Removed bookmark", "success");
    });

    // Copy link / citation
    document.getElementById("drawer-share-btn")?.addEventListener("click", async () => {
      const url = `${window.location.origin}${window.location.pathname}${buildStudioHash(text.id, { segment: segmentRef })}`;
      const ok = await copyToClipboard(url);
      showToast(ok ? `Copied verse link (${segmentRef}) to clipboard` : url, ok ? "success" : "info");
    });

    this.drawerEl.classList.add("open");
    this.drawerEl.setAttribute("aria-hidden", "false");
    this.backdropEl.classList.add("open");
    this.applyDockState();
  },

  close() {
    if (this.drawerEl) {
      this.drawerEl.classList.remove("open", "docked");
      this.drawerEl.setAttribute("aria-hidden", "true");
    }
    if (this.backdropEl) {
      this.backdropEl.classList.remove("open", "docked-hidden");
    }
    document.body.classList.remove("drawer-docked");
    if (this.lastFocusedEl && typeof this.lastFocusedEl.focus === "function") {
      this.lastFocusedEl = null;
    }
  }
};
