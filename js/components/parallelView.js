// Convivium Parallel Comparison Studio Component

import { AUTHORS } from "../data/authors.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { DiffService } from "../services/diff.js";
import { ScansionService } from "../services/scansion.js";
import { CommentaryDrawer } from "./commentaryDrawer.js";
import { ShareCardModal } from "./shareCardModal.js";
import { escapeHtml, escapeAttr, formatPoeticLines, getLanguageMeta, showToast } from "../services/utils.js";
import {
  buildStudioHash,
  syncStudioUrlSilently,
  resolveSectionId,
  renderSourceWithLexicon,
  attachLexiconPopovers,
  closeLexiconPopover,
  sortEditionsChronologically
} from "../services/studioHelpers.js";

export const ParallelView = {
  text: null,
  textId: null,
  activeEditions: [],
  selectedSegmentRef: null,
  diffMode: false,
  baselineEdition: "", // "" (active variance) | "literal" | editionId
  showLiteral: true,
  showScansion: false,
  currentSection: null,
  _cleanupFns: [],

  destroy() {
    this._cleanupFns.forEach(fn => fn());
    this._cleanupFns = [];
    closeLexiconPopover();
  },

  async loadAndRender(containerEl, textId, routeParams = new URLSearchParams()) {
    this.destroy();
    const isSameText = this.textId === textId && this.text;
    this.textId = textId;

    if (!isSameText) {
      containerEl.innerHTML = `
        <div class="studio-loading">
          <div style="font-size: 2rem;">🏛️</div>
          <div>Loading aligned editions…</div>
        </div>`;
    }

    const loaded = await CorpusLoader.loadTextById(textId);
    if (this.textId !== textId) return; // Guard against race if user navigated away
    this.text = loaded;

    if (!this.text) {
      containerEl.innerHTML = `<div style="padding: 2rem; text-align: center;">Text not found. <a href="#/catalog" class="btn btn-secondary btn-sm">Return to Catalog</a></div>`;
      return;
    }

    const settings = StorageService.getSettings();
    this.diffMode = settings.diffHighlight || false;
    this.showLiteral = settings.showLiteralGloss !== false;

    const reqEditions = (routeParams.get("editions") || "").split(",").map(s => s.trim()).filter(Boolean);
    const reqSection = routeParams.get("section") || "";
    const reqSegment = routeParams.get("segment") || "";
    const reqBaseline = routeParams.get("baseline") || "";

    const validEdIds = new Set((this.text.sourceEditions || []).map(e => e.id));

    if (reqEditions.length > 0 && reqEditions.every(id => validEdIds.has(id))) {
      this.activeEditions = reqEditions;
    } else if (!isSameText || !this.activeEditions.length || !this.activeEditions.every(id => validEdIds.has(id))) {
      const sourceEd = this.text.sourceEditions.find(e => e.type === "source")?.id || this.text.sourceEditions[0]?.id;
      const transEds = this.text.sourceEditions.filter(e => e.type === "translation").map(e => e.id).slice(0, 3);
      this.activeEditions = [sourceEd, ...transEds].filter(Boolean);
    }

    this.baselineEdition = (reqBaseline === "literal" || validEdIds.has(reqBaseline)) ? reqBaseline : "";
    this.selectedSegmentRef = reqSegment || (isSameText ? this.selectedSegmentRef : null);
    this.currentSection = resolveSectionId(
      this.text,
      reqSection,
      this.selectedSegmentRef,
      isSameText ? this.currentSection : null
    );

    this.render(containerEl, Boolean(reqSegment));
  },

  _syncUrl() {
    if (!this.text) return;
    syncStudioUrlSilently(this.text.id, {
      mode: "parallel",
      section: this.currentSection,
      segment: this.selectedSegmentRef,
      editions: this.activeEditions,
      baseline: this.baselineEdition
    });
  },

  navigateToSegment(containerEl, segmentRef) {
    if (!this.text) return;
    const neededSection = resolveSectionId(this.text, this.currentSection, segmentRef, this.currentSection);
    this.selectedSegmentRef = segmentRef;
    StorageService.saveLastVisited(this.text.id, segmentRef);

    if (neededSection !== this.currentSection) {
      this.currentSection = neededSection;
      this.render(containerEl, true);
      return;
    }

    containerEl.querySelectorAll(".parallel-row").forEach(r => {
      r.classList.toggle("selected-row", r.dataset.segRef === segmentRef);
    });
    const targetRow = containerEl.querySelector(`[data-seg-ref="${CSS.escape(segmentRef)}"]`);
    if (targetRow) {
      targetRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    this._syncUrl();
    CommentaryDrawer.open(this.text, segmentRef, {
      onNavigateSegment: (nextRef) => this.navigateToSegment(containerEl, nextRef)
    });
  },

  render(containerEl, scrollToSelected = false) {
    this.destroy();
    if (!this.text) return;

    // Sanitize active editions
    this.activeEditions = this.activeEditions.filter(edId => this.text.sourceEditions.some(e => e.id === edId));
    if (this.activeEditions.length === 0) {
      const sourceEd = this.text.sourceEditions.find(e => e.type === "source")?.id || this.text.sourceEditions[0]?.id;
      const transEds = this.text.sourceEditions.filter(e => e.type === "translation").map(e => e.id).slice(0, 3);
      this.activeEditions = [sourceEd, ...transEds].filter(Boolean);
    }

    const author = AUTHORS.find(a => a.id === this.text.authorId);
    const authorName = author ? author.name : this.text.authorId;
    const settings = StorageService.getSettings();
    const langMeta = getLanguageMeta(this.text.language);
    const hasMeter = Boolean(
      this.text.segments?.some(s => s.scansion) ||
      ScansionService.getMeterInfo(this.text.sourceEditions?.find(e => e.type === "source")?.meter, this.text.format)
    );

    const hasSections = this.text.sections && this.text.sections.length > 1;
    let visibleSegments = this.text.segments || [];
    if (hasSections && this.currentSection) {
      const section = this.text.sections.find(s => s.id === this.currentSection);
      if (section) {
        const refSet = new Set(section.segmentRefs);
        visibleSegments = visibleSegments.filter(seg => refSet.has(seg.ref));
      }
    }
    const currentSectionObj = hasSections ? this.text.sections.find(s => s.id === this.currentSection) : null;
    const currentSectionIdx = hasSections ? this.text.sections.findIndex(s => s.id === this.currentSection) : -1;
    const prevSection = hasSections && currentSectionIdx > 0 ? this.text.sections[currentSectionIdx - 1] : null;
    const nextSection = hasSections && currentSectionIdx < this.text.sections.length - 1 ? this.text.sections[currentSectionIdx + 1] : null;

    const colCount = this.activeEditions.length;
    const gridTemplateCols = colCount <= 1
      ? `minmax(280px, 1fr)`
      : `minmax(280px, 1.2fr) ` + Array(Math.max(0, colCount - 1)).fill("minmax(260px, 1fr)").join(" ");

    const activeTransIds = this.activeEditions.filter(id => {
      const ed = this.text.sourceEditions.find(e => e.id === id);
      return ed && ed.type === "translation";
    });

    const containerClasses = [
      "parallel-studio-container",
      settings.pinnedOriginal && colCount >= 3 ? "pinned-original" : "",
      settings.showLineNumbers === false ? "hide-line-numbers" : ""
    ].filter(Boolean).join(" ");

    containerEl.innerHTML = `
      <!-- Studio Toolbar -->
      <div class="studio-toolbar">
        <div class="studio-title-block">
          <a href="#/texts/${encodeURIComponent(this.text.id)}" class="back-btn">
            &larr; Overview
          </a>
          <div>
            <div class="studio-work-title">${escapeHtml(this.text.title)} <span style="font-size: 0.9rem; color: var(--text-muted); font-weight: normal;">(${escapeHtml(this.text.originalTitle)})</span></div>
            <div class="studio-work-author">${escapeHtml(authorName)} • ${escapeHtml(this.text.passageRef)}</div>
          </div>
        </div>

        <div class="mobile-interlinear-hint">
          <span>📱 Small screen detected: For vertical reading, switch to </span>
          <a href="${buildStudioHash(this.text.id, { mode: "interlinear", section: this.currentSection, segment: this.selectedSegmentRef, editions: activeTransIds, baseline: this.baselineEdition })}" class="mobile-hint-link">Interlinear Mode ➔</a>
        </div>

        <div class="studio-controls-group">
          <div class="toggle-group" role="group" aria-label="Studio View Mode">
            <button class="toggle-btn active" id="btn-view-parallel" title="Side-by-side parallel columns">
              <span>⫼</span> Parallel
            </button>
            <button class="toggle-btn" id="btn-view-interlinear" title="Line-by-line stacked view">
              <span>☰</span> Interlinear
            </button>
            <a href="${buildStudioHash(this.text.id, { mode: "book", section: this.currentSection, editions: activeTransIds })}" class="toggle-btn" title="Continuous book-page reading feel preview">
              <span>📖</span> Page Feel
            </a>
          </div>

          <button class="btn btn-secondary btn-sm ${this.diffMode ? "active" : ""}" id="btn-toggle-diff" title="Highlight lexical variance across active columns">
            <span>✨</span> Diff: <strong>${this.diffMode ? "ON" : "OFF"}</strong>
          </button>

          ${this.diffMode ? `
            <select id="select-diff-baseline" class="arena-select" title="Choose diff comparison mode" style="font-size: 0.78rem; padding: 0.3rem 0.5rem;">
              <option value="" ${!this.baselineEdition ? "selected" : ""}>Compare Active Columns</option>
              ${this.text.segments?.some(s => s.literal) ? `<option value="literal" ${this.baselineEdition === "literal" ? "selected" : ""}>Baseline: Literal Gloss</option>` : ""}
              ${activeTransIds.map(id => {
                const ed = this.text.sourceEditions.find(e => e.id === id);
                return `<option value="${escapeAttr(id)}" ${this.baselineEdition === id ? "selected" : ""}>Baseline: ${escapeHtml(ed?.name || id)}</option>`;
              }).join("")}
            </select>
          ` : ""}

          ${hasMeter ? `
            <button class="btn btn-secondary btn-sm ${this.showScansion ? "active" : ""}" id="btn-toggle-scansion" title="Show metrical scansion or reference meter schema">
              <span>⚡</span> Meter: <strong>${this.showScansion ? "ON" : "OFF"}</strong>
            </button>
          ` : ""}

          <button class="btn btn-secondary btn-sm ${this.showLiteral ? "active" : ""}" id="btn-toggle-literal" title="Toggle word-by-word literal English gloss">
            <span>📖</span> Gloss: <strong>${this.showLiteral ? "ON" : "OFF"}</strong>
          </button>

          <button class="btn btn-ghost btn-sm" id="btn-sort-chronological" title="Order translation columns chronologically by publication year">
            ⏳ By Year
          </button>

          <a href="#/matchmaker/${encodeURIComponent(this.text.id)}" class="btn btn-ghost btn-sm hide-mobile" title="60-second blind quiz to pick your translation">
            🎯 Matchmaker
          </a>

          <button type="button" class="btn btn-ghost btn-sm hide-mobile" id="btn-parallel-share-card" title="Create shareable comparison card">
            🃏 Share
          </button>

          <a href="#/import?for=${encodeURIComponent(this.text.id)}" class="btn btn-ghost btn-sm hide-mobile" title="Add your own translation column to this work">
            ✍️ + My Column
          </a>
        </div>
      </div>

      <!-- Passage Navigator Bar -->
      ${hasSections ? `
      <div class="passage-nav-bar">
        <span class="passage-nav-label">📜 Passage:</span>
        <button class="passage-nav-arrow ${!prevSection ? "disabled" : ""}" id="btn-passage-prev" title="${prevSection ? "Previous: " + escapeAttr(prevSection.title) : "No previous passage"}" ${!prevSection ? "disabled" : ""}>‹</button>
        <div class="passage-nav-dropdown-wrap">
          <button class="passage-nav-current" id="btn-passage-select" aria-haspopup="listbox" title="Jump to another passage">
            <span class="passage-nav-current-title">${escapeHtml(currentSectionObj ? currentSectionObj.title : "Select Passage")}</span>
            <span class="passage-nav-caret">▼</span>
          </button>
          <div class="passage-nav-menu" id="passage-nav-menu" role="listbox">
            ${this.text.sections.map((sec, i) => `
              <button class="passage-nav-menu-item ${sec.id === this.currentSection ? "active" : ""}" data-section-id="${escapeAttr(sec.id)}">
                <span class="passage-nav-menu-num">${i + 1}</span>
                <span class="passage-nav-menu-title">${escapeHtml(sec.title)}</span>
                ${sec.id === this.currentSection ? '<span class="passage-nav-menu-check">✓</span>' : ""}
              </button>
            `).join("")}
          </div>
        </div>
        <button class="passage-nav-arrow ${!nextSection ? "disabled" : ""}" id="btn-passage-next" title="${nextSection ? "Next: " + escapeAttr(nextSection.title) : "No next passage"}" ${!nextSection ? "disabled" : ""}>›</button>
        <span class="passage-nav-count">${currentSectionIdx + 1} / ${this.text.sections.length}</span>
      </div>
      ` : ""}

      <!-- Edition Selector Bar -->
      <div class="editions-selector-bar">
        <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted);">
          Active Columns (${this.activeEditions.length}):
        </span>

        ${this.activeEditions.map(edId => {
          const ed = this.text.sourceEditions.find(e => e.id === edId);
          if (!ed) return "";
          const isSource = ed.type === "source";
          return `
            <button class="edition-toggle-chip active" data-ed-id="${escapeAttr(ed.id)}" title="Click to hide column">
              <span>${isSource ? "🏛️ " : "✒️ "}${escapeHtml(ed.name)}</span>
              ${this.activeEditions.length > 1 ? '<span style="font-size: 0.7rem; opacity: 0.7; margin-left: 2px;">✕</span>' : ""}
            </button>
          `;
        }).join("")}

        <div class="add-edition-dropdown">
          <button class="btn-add-edition" id="btn-toggle-add-edition-menu" aria-haspopup="true" title="Add or toggle translations">
            <span>➕ Add Translation (${this.text.sourceEditions.length - this.activeEditions.length} more)</span>
            <span style="font-size: 0.65rem; opacity: 0.8;">▼</span>
          </button>

          <div class="add-edition-menu" id="add-edition-menu">
            <div class="add-edition-menu-header">Select Editions to Compare</div>
            ${this.text.sourceEditions.map(ed => {
              const isActive = this.activeEditions.includes(ed.id);
              const isSource = ed.type === "source";
              return `
                <button class="edition-menu-item ${isActive ? "active" : ""}" data-toggle-ed="${escapeAttr(ed.id)}">
                  <div class="edition-menu-item-info">
                    <span class="edition-menu-item-name">${isSource ? "🏛️ " : "✒️ "}${escapeHtml(ed.name)}</span>
                    <span class="edition-menu-item-meta">${escapeHtml([ed.year, ed.format, ed.highlights].filter(Boolean).join(" • "))}</span>
                  </div>
                  <span class="edition-menu-item-check">${isActive ? "✓" : "+"}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Parallel Studio Grid -->
      <div class="${containerClasses}">
        <div class="parallel-header-row" style="grid-template-columns: ${gridTemplateCols};">
          ${this.activeEditions.map((edId, colIdx) => {
            const ed = this.text.sourceEditions.find(e => e.id === edId);
            if (!ed) return "";
            const isSource = ed.type === "source";

            return `
              <div class="parallel-col-header ${isSource ? "source-header" : ""}">
                <div class="col-header-title">
                  <span>${escapeHtml(ed.name || edId)}</span>
                  <div style="display: flex; align-items: center; gap: 2px;">
                    ${colIdx > 0 ? `<button class="btn-icon btn-move-col" data-move-ed="${escapeAttr(ed.id)}" data-dir="-1" title="Move column left" style="width: 20px; height: 20px; font-size: 0.75rem;">‹</button>` : ""}
                    ${colIdx < this.activeEditions.length - 1 ? `<button class="btn-icon btn-move-col" data-move-ed="${escapeAttr(ed.id)}" data-dir="1" title="Move column right" style="width: 20px; height: 20px; font-size: 0.75rem;">›</button>` : ""}
                    ${this.activeEditions.length > 2 ? `<button class="btn-icon btn-remove-col" data-remove-ed="${escapeAttr(ed.id)}" title="Hide this column" style="width: 20px; height: 20px; font-size: 0.78rem;">✕</button>` : ""}
                  </div>
                </div>
                <div class="col-header-meta">
                  <span>${escapeHtml(ed.year || "")}</span>
                  ${ed.meter ? `• <span>${escapeHtml(ed.meter)}</span>` : ""}
                  ${ed.format ? `<span class="pill pill-verse" style="padding: 0.1rem 0.4rem; font-size: 0.65rem;">${escapeHtml(ed.format)}</span>` : ""}
                  ${ed.isCustomColumn ? `<button class="btn-ghost btn-delete-custom-col" data-col-id="${escapeAttr(ed.id)}" title="Delete custom column" style="color: var(--accent-danger); font-size: 0.7rem;">🗑️ Delete</button>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <div class="parallel-body">
          ${visibleSegments.map(seg => {
            const isSelected = this.selectedSegmentRef === seg.ref;
            const isBookmarked = StorageService.isBookmarked(this.text.id, seg.ref);
            const transMap = seg.translations || {};
            const scansionObj = this.showScansion ? ScansionService.renderSegmentScansion(seg, this.text) : null;

            return `
              <div
                class="parallel-row ${isSelected ? "selected-row" : ""}"
                tabindex="0"
                data-seg-ref="${escapeAttr(seg.ref)}"
                style="grid-template-columns: ${gridTemplateCols};"
              >
                ${this.activeEditions.map(edId => {
                  const ed = this.text.sourceEditions.find(e => e.id === edId);
                  if (!ed) return "";
                  const isSource = ed.type === "source";

                  if (isSource) {
                    const sourceHtml = renderSourceWithLexicon(seg.source, seg.vocab);
                    const literalHtml = seg.literal ? formatPoeticLines(seg.literal) : "";

                    return `
                      <div class="parallel-cell source-cell">
                        <div class="line-meta-badge">
                          <span class="line-num-label">Line ${escapeHtml(seg.lineNum)} (${escapeHtml(seg.ref)})</span>
                          <div style="display: flex; gap: 0.35rem; align-items: center;">
                            ${seg.variants && seg.variants.length > 0 ? `
                              <span class="variant-tag" title="Variant readings / Apparatus Criticus in manuscripts">
                                🏛️ var
                              </span>
                            ` : ""}
                            ${seg.notes ? `<span class="has-commentary-dot" title="Scholarly commentary available"></span>` : ""}
                            <button class="btn-icon btn-bookmark" data-ref="${escapeAttr(seg.ref)}" title="Bookmark this verse" style="width: 22px; height: 22px; font-size: 0.8rem;">
                              ${isBookmarked ? "⭐" : "☆"}
                            </button>
                          </div>
                        </div>
                        ${scansionObj ? `
                          <div class="inline-scansion-line" title="${escapeAttr(scansionObj.label)}">
                            ${scansionObj.html}
                          </div>
                        ` : ""}
                        <div class="source-text" lang="${langMeta.bcp47}" dir="${langMeta.dir}" style="font-weight: 600; color: var(--text-primary);">
                          ${sourceHtml}
                        </div>
                        ${this.showLiteral && literalHtml ? `
                          <div class="literal-gloss">${literalHtml}</div>
                        ` : ""}
                      </div>
                    `;
                  }

                  const rawText = transMap[edId];
                  let formattedLine;
                  if (!rawText) {
                    formattedLine = `<span style="color: var(--text-muted); font-style: italic;">[Line not aligned]</span>`;
                  } else if (this.diffMode) {
                    const otherActiveTexts = activeTransIds
                      .filter(otherId => otherId !== edId)
                      .map(otherId => transMap[otherId])
                      .filter(Boolean);

                    const baselineText = this.baselineEdition === "literal"
                      ? (seg.literal || "")
                      : (this.baselineEdition && this.baselineEdition !== edId ? (transMap[this.baselineEdition] || "") : null);

                    const newlineReady = rawText.replace(/\s*\/\s*/g, "\n");
                    formattedLine = DiffService.highlightVariance(newlineReady, otherActiveTexts, { baselineText }).replace(/\n/g, "<br/>");
                  } else {
                    formattedLine = formatPoeticLines(rawText);
                  }

                  const edLabel = ed.name ? ed.name.split(" (")[0] : edId;
                  const wordCount = this.diffMode && rawText ? DiffService.getTextMetrics(rawText).words : null;

                  return `
                    <div class="parallel-cell">
                      <div class="line-meta-badge">
                        <span>${escapeHtml(edLabel)}</span>
                        ${wordCount !== null ? `<span style="opacity: 0.7;">${wordCount}w</span>` : ""}
                      </div>
                      <div class="translation-line">
                        ${formattedLine}
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    this._syncUrl();
    this.attachEventListeners(containerEl);

    if (scrollToSelected && this.selectedSegmentRef) {
      setTimeout(() => {
        const targetRow = containerEl.querySelector(`[data-seg-ref="${CSS.escape(this.selectedSegmentRef)}"]`);
        if (targetRow) {
          targetRow.scrollIntoView({ behavior: "smooth", block: "center" });
          CommentaryDrawer.open(this.text, this.selectedSegmentRef, {
            onNavigateSegment: (nextRef) => this.navigateToSegment(containerEl, nextRef)
          });
        }
      }, 80);
    }
  },

  attachEventListeners(containerEl) {
    // Passage Navigator
    const hasSections = this.text.sections && this.text.sections.length > 1;
    if (hasSections) {
      const prevBtn = containerEl.querySelector("#btn-passage-prev");
      const nextBtn = containerEl.querySelector("#btn-passage-next");
      const selectBtn = containerEl.querySelector("#btn-passage-select");
      const navMenu = containerEl.querySelector("#passage-nav-menu");

      prevBtn?.addEventListener("click", () => {
        const idx = this.text.sections.findIndex(s => s.id === this.currentSection);
        if (idx > 0) {
          this.currentSection = this.text.sections[idx - 1].id;
          this.render(containerEl);
        }
      });

      nextBtn?.addEventListener("click", () => {
        const idx = this.text.sections.findIndex(s => s.id === this.currentSection);
        if (idx < this.text.sections.length - 1) {
          this.currentSection = this.text.sections[idx + 1].id;
          this.render(containerEl);
        }
      });

      const positionMenu = () => {
        if (!navMenu || !selectBtn) return;
        const rect = selectBtn.getBoundingClientRect();
        navMenu.style.top = `${rect.bottom + 6}px`;
        navMenu.style.left = `${Math.max(8, Math.min(window.innerWidth - 340, rect.left))}px`;
        navMenu.style.width = `${Math.max(320, rect.width)}px`;
      };

      selectBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = navMenu.classList.toggle("open");
        selectBtn.classList.toggle("open", isOpen);
        if (isOpen) positionMenu();
      });

      containerEl.querySelectorAll("[data-section-id]").forEach(item => {
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          this.currentSection = item.dataset.sectionId;
          this.render(containerEl);
        });
      });

      const closeNavMenu = (evt) => {
        if (navMenu && !navMenu.contains(evt.target) && !selectBtn?.contains(evt.target)) {
          navMenu.classList.remove("open");
          selectBtn?.classList.remove("open");
        }
      };
      document.addEventListener("click", closeNavMenu);
      this._cleanupFns.push(() => document.removeEventListener("click", closeNavMenu));
    }

    // Row selection, hover, and keyboard Enter/Space
    const rows = containerEl.querySelectorAll(".parallel-row");
    rows.forEach(row => {
      row.addEventListener("mouseenter", () => row.classList.add("hovered-row"));
      row.addEventListener("mouseleave", () => row.classList.remove("hovered-row"));
      row.addEventListener("click", () => {
        this.navigateToSegment(containerEl, row.dataset.segRef);
      });
      row.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && e.target === row) {
          e.preventDefault();
          this.navigateToSegment(containerEl, row.dataset.segRef);
        }
      });
    });

    // Bookmark buttons inside rows
    containerEl.querySelectorAll(".btn-bookmark").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const ref = btn.dataset.ref;
        const saved = StorageService.toggleBookmark({
          textId: this.text.id,
          textTitle: this.text.title,
          segmentRef: ref
        });
        btn.textContent = saved ? "⭐" : "☆";
        showToast(saved ? `Bookmarked ${this.text.title} (${ref})` : "Removed bookmark", "success");
      });
    });

    // Safe ArrowUp / ArrowDown navigation (cleaned up on destroy, never hijacks inputs or modals)
    const handleKeyNav = (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;
      if (document.querySelector(".modal-overlay.open")) return;

      const rowArr = [...containerEl.querySelectorAll(".parallel-row")];
      if (!rowArr.length) return;

      // Only intercept arrow keys once a segment row is selected (allows normal page scroll otherwise)
      const currentIdx = rowArr.findIndex(r => r.classList.contains("selected-row"));
      if (currentIdx < 0) return;

      e.preventDefault();
      const nextIdx = e.key === "ArrowDown"
        ? Math.min(currentIdx + 1, rowArr.length - 1)
        : Math.max(currentIdx - 1, 0);

      this.navigateToSegment(containerEl, rowArr[nextIdx].dataset.segRef);
    };
    document.addEventListener("keydown", handleKeyNav);
    this._cleanupFns.push(() => document.removeEventListener("keydown", handleKeyNav));

    // Edition toggle chips
    containerEl.querySelectorAll(".edition-toggle-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const edId = chip.dataset.edId;
        if (this.activeEditions.length > 1) {
          this.activeEditions = this.activeEditions.filter(id => id !== edId);
          this.render(containerEl);
        }
      });
    });

    // Add Edition Dropdown Menu
    const addMenuBtn = containerEl.querySelector("#btn-toggle-add-edition-menu");
    const addMenu = containerEl.querySelector("#add-edition-menu");
    if (addMenuBtn && addMenu) {
      addMenuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        addMenu.classList.toggle("open");
      });
      const closeMenu = (evt) => {
        if (!addMenu.contains(evt.target) && !addMenuBtn.contains(evt.target)) {
          addMenu.classList.remove("open");
        }
      };
      document.addEventListener("click", closeMenu);
      this._cleanupFns.push(() => document.removeEventListener("click", closeMenu));
    }

    containerEl.querySelectorAll(".edition-menu-item").forEach(item => {
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        const edId = item.dataset.toggleEd;
        if (this.activeEditions.includes(edId)) {
          if (this.activeEditions.length > 1) {
            this.activeEditions = this.activeEditions.filter(id => id !== edId);
          }
        } else {
          this.activeEditions.push(edId);
        }
        this.render(containerEl);
      });
    });

    // Move / Remove / Delete Custom Columns
    containerEl.querySelectorAll(".btn-move-col").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const edId = btn.dataset.moveEd;
        const dir = parseInt(btn.dataset.dir, 10);
        const idx = this.activeEditions.indexOf(edId);
        const swapIdx = idx + dir;
        if (idx >= 0 && swapIdx >= 0 && swapIdx < this.activeEditions.length) {
          const copy = [...this.activeEditions];
          [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
          this.activeEditions = copy;
          this.render(containerEl);
        }
      });
    });

    containerEl.querySelectorAll(".btn-remove-col").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const edId = btn.dataset.removeEd;
        if (this.activeEditions.length > 1) {
          this.activeEditions = this.activeEditions.filter(id => id !== edId);
          this.render(containerEl);
        }
      });
    });

    containerEl.querySelectorAll(".btn-delete-custom-col").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const colId = btn.dataset.colId;
        StorageService.deleteCustomColumn(this.text.id, colId);
        this.activeEditions = this.activeEditions.filter(id => id !== colId);
        this.text = await CorpusLoader.loadTextById(this.text.id);
        showToast("Removed custom translation column", "info");
        this.render(containerEl);
      });
    });

    // Toolbar Controls
    containerEl.querySelector("#btn-sort-chronological")?.addEventListener("click", () => {
      this.activeEditions = sortEditionsChronologically(this.activeEditions, this.text.sourceEditions);
      showToast("Ordered columns chronologically", "info");
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-toggle-diff")?.addEventListener("click", () => {
      this.diffMode = !this.diffMode;
      StorageService.updateSetting("diffHighlight", this.diffMode);
      this.render(containerEl);
    });

    containerEl.querySelector("#select-diff-baseline")?.addEventListener("change", (e) => {
      this.baselineEdition = e.target.value;
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-toggle-scansion")?.addEventListener("click", () => {
      this.showScansion = !this.showScansion;
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-toggle-literal")?.addEventListener("click", () => {
      this.showLiteral = !this.showLiteral;
      StorageService.updateSetting("showLiteralGloss", this.showLiteral);
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-parallel-share-card")?.addEventListener("click", () => {
      const seg = this.text.segments.find(s => s.ref === this.selectedSegmentRef) || this.text.segments[0];
      const activeTrans = this.activeEditions.filter(id => {
        const ed = this.text.sourceEditions.find(e => e.id === id);
        return ed && ed.type === "translation";
      });
      ShareCardModal.open(this.text, seg, activeTrans);
    });

    containerEl.querySelector("#btn-view-interlinear")?.addEventListener("click", () => {
      const transEds = this.activeEditions.filter(id => {
        const ed = this.text.sourceEditions.find(e => e.id === id);
        return ed && ed.type === "translation";
      });
      window.location.hash = buildStudioHash(this.text.id, {
        mode: "interlinear",
        section: this.currentSection,
        segment: this.selectedSegmentRef,
        editions: transEds,
        baseline: this.baselineEdition
      });
    });

    attachLexiconPopovers(containerEl);
  }
};
