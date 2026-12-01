// Convivium Global Search Modal Component
// Accessible dialog with debounced async search, diacritic-insensitive highlighting, personal notes search, and keyboard navigation.

import { SearchService } from "../services/search.js";
import { escapeHtml, escapeAttr, debounce, getLanguageMeta } from "../services/utils.js";

export const SearchModal = {
  modalEl: null,
  searchInput: null,
  resultsList: null,
  previousFocus: null,
  activeResultIndex: -1,
  searchSeq: 0,

  init() {
    if (!document.getElementById("search-modal-root")) {
      const root = document.createElement("div");
      root.id = "search-modal-root";
      root.innerHTML = `
        <div class="modal-overlay" id="search-modal-overlay">
          <div class="modal-container search-modal-box" role="dialog" aria-modal="true" aria-labelledby="search-modal-title">
            <div class="modal-header">
              <div class="modal-title" id="search-modal-title">🔍 Search Convivium Library</div>
              <button class="btn-icon" id="btn-close-search" aria-label="Close search modal">✕</button>
            </div>
            <div class="modal-body">
              <div class="search-input-wrapper">
                <span class="search-icon-inside" aria-hidden="true">🔍</span>
                <input 
                  type="search" 
                  class="search-main-input" 
                  id="global-search-input" 
                  placeholder="Search source words (with or without accents), translations, authors, or notes..." 
                  autocomplete="off"
                />
              </div>
              <div class="search-results-list" id="search-results-container" role="listbox">
                <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                  Type at least 2 letters (e.g. <em>andra</em>, <em>ἄνδρα</em>, <em>Wilson</em>, <em>wrath</em>) • Use <kbd class="kbd-shortcut">↑</kbd> <kbd class="kbd-shortcut">↓</kbd> <kbd class="kbd-shortcut">Enter</kbd>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(root);

      this.modalEl = document.getElementById("search-modal-overlay");
      this.searchInput = document.getElementById("global-search-input");
      this.resultsList = document.getElementById("search-results-container");

      this.modalEl.addEventListener("click", (e) => {
        if (e.target === this.modalEl) this.close();
      });
      document.getElementById("btn-close-search").addEventListener("click", () => this.close());

      const debouncedSearch = debounce((val) => this.performSearch(val), 150);
      this.searchInput.addEventListener("input", (e) => {
        debouncedSearch(e.target.value);
      });

      this.searchInput.addEventListener("keydown", (e) => {
        const items = [...this.resultsList.querySelectorAll(".search-result-item")];
        if (!items.length) return;

        if (e.key === "ArrowDown") {
          e.preventDefault();
          this.activeResultIndex = (this.activeResultIndex + 1) % items.length;
          this._updateActiveItem(items);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          this.activeResultIndex = (this.activeResultIndex - 1 + items.length) % items.length;
          this._updateActiveItem(items);
        } else if (e.key === "Enter" && this.activeResultIndex >= 0 && items[this.activeResultIndex]) {
          e.preventDefault();
          items[this.activeResultIndex].click();
        }
      });

      document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
          e.preventDefault();
          this.open();
        } else if (
          e.key === "/" &&
          !this.isOpen() &&
          document.activeElement &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName) &&
          !document.activeElement.isContentEditable
        ) {
          e.preventDefault();
          this.open();
        } else if (e.key === "Escape" && this.isOpen()) {
          this.close();
        }
      });
    } else {
      this.modalEl = document.getElementById("search-modal-overlay");
      this.searchInput = document.getElementById("global-search-input");
      this.resultsList = document.getElementById("search-results-container");
    }
  },

  _updateActiveItem(items) {
    items.forEach((el, idx) => {
      el.classList.toggle("active-result", idx === this.activeResultIndex);
      if (idx === this.activeResultIndex) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  },

  isOpen() {
    return this.modalEl && this.modalEl.classList.contains("open");
  },

  open() {
    this.init();
    this.previousFocus = document.activeElement;
    this.modalEl.classList.add("open");
    setTimeout(() => {
      this.searchInput.focus();
      this.searchInput.select();
    }, 40);
  },

  close() {
    if (this.modalEl) {
      this.modalEl.classList.remove("open");
      this.searchInput.value = "";
      this.activeResultIndex = -1;
      if (this.previousFocus && typeof this.previousFocus.focus === "function") {
        this.previousFocus.focus();
      }
    }
  },

  async performSearch(query) {
    this.activeResultIndex = -1;
    if (!query || query.trim().length < 2) {
      this.resultsList.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
          Type at least 2 letters to search the classical &amp; world literature library...
        </div>
      `;
      return;
    }

    const seq = ++this.searchSeq;
    this.resultsList.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted);">Searching corpus…</div>`;

    const results = await SearchService.search(query);
    if (seq !== this.searchSeq) return; // Superseded by newer keystroke

    const hasAny =
      results.authors.length > 0 ||
      results.translators.length > 0 ||
      results.texts.length > 0 ||
      results.segments.length > 0 ||
      results.notes.length > 0;

    if (!hasAny) {
      this.resultsList.innerHTML = `
        <div style="text-align: center; padding: 2.5rem; color: var(--text-muted);">
          <h4>No results found for "${escapeHtml(query)}"</h4>
          <p style="font-size: 0.85rem;">Try searching without accents or with English synonyms.</p>
        </div>
      `;
      return;
    }

    let html = "";

    if (results.notes.length > 0) {
      html += `<div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-top: 0.5rem;">Personal Study Notes (${results.notes.length})</div>`;
      results.notes.slice(0, 5).forEach(n => {
        const href = `#/compare/${encodeURIComponent(n.textId)}?segment=${encodeURIComponent(n.segmentRef)}`;
        html += `
          <div class="search-result-item" role="option" data-href="${escapeAttr(href)}">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <strong>📝 ${escapeHtml(n.textTitle)} (${escapeHtml(n.segmentRef)})</strong>
              <span class="pill pill-notes" style="font-size: 0.65rem;">My Note</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--text-secondary);">${SearchService.highlightMatch(n.noteText.slice(0, 140), query)}</div>
          </div>
        `;
      });
    }

    if (results.texts.length > 0) {
      html += `<div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-top: 0.5rem;">Texts (${results.texts.length})</div>`;
      results.texts.slice(0, 8).forEach(t => {
        const langMeta = getLanguageMeta(t.language);
        const href = `#/compare/${encodeURIComponent(t.id)}`;
        html += `
          <div class="search-result-item" role="option" data-href="${escapeAttr(href)}">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <strong>${ SearchService.highlightMatch(t.title, query) } (${ SearchService.highlightMatch(t.originalTitle, query) })</strong>
              <span class="pill ${langMeta.pillClass}" style="font-size: 0.65rem;">${escapeHtml(t.language)}</span>
            </div>
            <div style="font-size: 0.85rem; color: var(--text-secondary);">${SearchService.highlightMatch((t.description || "").slice(0, 115) + "…", query)}</div>
          </div>
        `;
      });
    }

    if (results.segments.length > 0) {
      html += `<div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-top: 0.75rem;">Matching Verses &amp; Commentary (${results.segments.length})</div>`;
      results.segments.slice(0, 12).forEach(s => {
        const href = `#/compare/${encodeURIComponent(s.textId)}?segment=${encodeURIComponent(s.segmentRef)}`;
        html += `
          <div class="search-result-item" role="option" data-href="${escapeAttr(href)}">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
              <span style="font-weight: 600;">${escapeHtml(s.textTitle)} — Line ${escapeHtml(s.lineNum)} (${escapeHtml(s.segmentRef)})</span>
              <span class="pill pill-gold" style="font-size: 0.65rem;">${escapeHtml(s.matchSource)}</span>
            </div>
            <div style="color: var(--text-secondary); font-family: var(--font-serif-cormorant); font-size: 1.05rem;">
              ${SearchService.highlightMatch(s.matchContext, query)}
            </div>
          </div>
        `;
      });
    }

    if (results.authors.length > 0) {
      html += `<div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-top: 0.75rem;">Authors (${results.authors.length})</div>`;
      results.authors.slice(0, 6).forEach(a => {
        const href = `#/authors/${encodeURIComponent(a.id)}`;
        html += `
          <div class="search-result-item" role="option" data-href="${escapeAttr(href)}">
            <div><strong>${a.image} ${SearchService.highlightMatch(a.name, query)}</strong> (${SearchService.highlightMatch(a.originalName, query)}) — <span style="color: var(--text-muted);">${escapeHtml(a.era)}</span></div>
            <div style="font-size: 0.82rem; color: var(--text-secondary);">${SearchService.highlightMatch((a.bio || "").slice(0, 100) + "…", query)}</div>
          </div>
        `;
      });
    }

    if (results.translators.length > 0) {
      html += `<div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-top: 0.75rem;">Translators (${results.translators.length})</div>`;
      results.translators.slice(0, 8).forEach(t => {
        const href = `#/translators/${encodeURIComponent(t.id)}`;
        html += `
          <div class="search-result-item" role="option" data-href="${escapeAttr(href)}">
            <div><strong>✒️ ${SearchService.highlightMatch(t.name, query)}</strong> (${escapeHtml(t.century)})</div>
            <div style="font-size: 0.82rem; color: var(--text-secondary);">${SearchService.highlightMatch(t.style || "", query)}</div>
          </div>
        `;
      });
    }

    this.resultsList.innerHTML = html;

    const items = [...this.resultsList.querySelectorAll(".search-result-item")];
    items.forEach(item => {
      item.addEventListener("click", () => {
        const href = item.dataset.href;
        this.close();
        if (href) window.location.hash = href;
      });
    });

    if (items.length > 0) {
      this.activeResultIndex = 0;
      this._updateActiveItem(items);
    }
  }
};
