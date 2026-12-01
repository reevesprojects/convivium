// Convivium Interlinear & Stacked Comparative View Component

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

export const InterlinearView = {
  text: null,
  textId: null,
  activeEditions: [],
  selectedSegmentRef: null,
  diffMode: false,
  baselineEdition: "",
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
          <div style="font-size: 2rem;">📜</div>
          <div>Loading interlinear comparison…</div>
        </div>`;
    }

    const loaded = await CorpusLoader.loadTextById(textId);
    if (this.textId !== textId) return;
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

    const validTransIds = new Set(this.text.sourceEditions.filter(e => e.type === "translation").map(e => e.id));
    const filteredReq = reqEditions.filter(id => validTransIds.has(id));

    if (filteredReq.length > 0) {
      this.activeEditions = filteredReq;
    } else if (!isSameText || !this.activeEditions.length || !this.activeEditions.every(id => validTransIds.has(id))) {
      this.activeEditions = [...validTransIds].slice(0, 3);
    }

    this.baselineEdition = (reqBaseline === "literal" || validTransIds.has(reqBaseline)) ? reqBaseline : "";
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
      mode: "interlinear",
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

    const targetCard = containerEl.querySelector(`[data-seg-ref="${CSS.escape(segmentRef)}"]`);
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    this._syncUrl();
    CommentaryDrawer.open(this.text, segmentRef, {
      onNavigateSegment: (nextRef) => this.navigateToSegment(containerEl, nextRef)
    });
  },

  render(containerEl, scrollToSelected = false) {
    this.destroy();
    if (!this.text) return;

    this.activeEditions = this.activeEditions.filter(edId =>
      this.text.sourceEditions.some(e => e.id === edId && e.type === "translation")
    );
    if (this.activeEditions.length === 0) {
      this.activeEditions = this.text.sourceEditions.filter(e => e.type === "translation").map(e => e.id).slice(0, 3);
    }

    const author = AUTHORS.find(a => a.id === this.text.authorId);
    const authorName = author ? author.name : this.text.authorId;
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

    const allTransEditions = this.text.sourceEditions.filter(e => e.type === "translation");

    containerEl.innerHTML = `
      <!-- Studio Toolbar -->
      <div class="studio-toolbar">
        <div class="studio-title-block">
          <a href="#/texts/${encodeURIComponent(this.text.id)}" class="back-btn">
            &larr; Overview
          </a>
          <div>
            <div class="studio-work-title">${escapeHtml(this.text.title)} <span style="font-size: 0.9rem; color: var(--text-muted); font-weight: normal;">(${escapeHtml(this.text.originalTitle)})</span></div>
            <div class="studio-work-author">${escapeHtml(authorName)} • Interlinear Stacked View</div>
          </div>
        </div>

        <div class="studio-controls-group">
          <div class="toggle-group" role="group" aria-label="Studio View Mode">
            <button class="toggle-btn" id="btn-view-parallel-switch" title="Side-by-side parallel columns">
              <span>⫼</span> Parallel
            </button>
            <button class="toggle-btn active" id="btn-view-interlinear-switch" title="Line-by-line stacked view">
              <span>☰</span> Interlinear
            </button>
            <a href="${buildStudioHash(this.text.id, { mode: "book", section: this.currentSection, editions: this.activeEditions })}" class="toggle-btn" title="Continuous book-page reading feel preview">
              <span>📖</span> Page Feel
            </a>
          </div>

          <button class="btn btn-secondary btn-sm ${this.diffMode ? "active" : ""}" id="btn-toggle-interlinear-diff" title="Highlight lexical variance across active translators">
            <span>✨</span> Diff: <strong>${this.diffMode ? "ON" : "OFF"}</strong>
          </button>

          ${this.diffMode ? `
            <select id="select-interlinear-baseline" class="arena-select" title="Choose diff comparison mode" style="font-size: 0.78rem; padding: 0.3rem 0.5rem;">
              <option value="" ${!this.baselineEdition ? "selected" : ""}>Compare Active Translators</option>
              ${this.text.segments?.some(s => s.literal) ? `<option value="literal" ${this.baselineEdition === "literal" ? "selected" : ""}>Baseline: Literal Gloss</option>` : ""}
              ${this.activeEditions.map(id => {
                const ed = this.text.sourceEditions.find(e => e.id === id);
                return `<option value="${escapeAttr(id)}" ${this.baselineEdition === id ? "selected" : ""}>Baseline: ${escapeHtml(ed?.name || id)}</option>`;
              }).join("")}
            </select>
          ` : ""}

          ${hasMeter ? `
            <button class="btn btn-secondary btn-sm ${this.showScansion ? "active" : ""}" id="btn-toggle-interlinear-scansion" title="Show metrical scansion or reference schema">
              <span>⚡</span> Meter: <strong>${this.showScansion ? "ON" : "OFF"}</strong>
            </button>
          ` : ""}

          <button class="btn btn-secondary btn-sm ${this.showLiteral ? "active" : ""}" id="btn-toggle-interlinear-literal" title="Toggle literal English gloss">
            <span>📖</span> Gloss: <strong>${this.showLiteral ? "ON" : "OFF"}</strong>
          </button>

          <button class="btn btn-ghost btn-sm" id="btn-interlinear-sort-year" title="Order active translators chronologically">
            ⏳ By Year
          </button>

          <a href="#/matchmaker/${encodeURIComponent(this.text.id)}" class="btn btn-ghost btn-sm hide-mobile" title="60-second blind quiz to pick your translation">
            🎯 Matchmaker
          </a>

          <button type="button" class="btn btn-ghost btn-sm hide-mobile" id="btn-interlinear-share-card" title="Create shareable comparison card">
            🃏 Share
          </button>
        </div>
      </div>

      <!-- Passage Navigator Bar -->
      ${hasSections ? `
      <div class="passage-nav-bar">
        <span class="passage-nav-label">📜 Passage:</span>
        <button class="passage-nav-arrow ${!prevSection ? "disabled" : ""}" id="btn-passage-prev" ${!prevSection ? "disabled" : ""}>‹</button>
        <div class="passage-nav-dropdown-wrap">
          <button class="passage-nav-current" id="btn-passage-select">
            <span class="passage-nav-current-title">${escapeHtml(currentSectionObj ? currentSectionObj.title : "Select Passage")}</span>
            <span class="passage-nav-caret">▼</span>
          </button>
          <div class="passage-nav-menu" id="passage-nav-menu">
            ${this.text.sections.map((sec, i) => `
              <button class="passage-nav-menu-item ${sec.id === this.currentSection ? "active" : ""}" data-section-id="${escapeAttr(sec.id)}">
                <span class="passage-nav-menu-num">${i + 1}</span>
                <span class="passage-nav-menu-title">${escapeHtml(sec.title)}</span>
                ${sec.id === this.currentSection ? '<span class="passage-nav-menu-check">✓</span>' : ""}
              </button>
            `).join("")}
          </div>
        </div>
        <button class="passage-nav-arrow ${!nextSection ? "disabled" : ""}" id="btn-passage-next" ${!nextSection ? "disabled" : ""}>›</button>
        <span class="passage-nav-count">${currentSectionIdx + 1} / ${this.text.sections.length}</span>
      </div>
      ` : ""}

      <!-- Editions Selector Bar -->
      <div class="editions-selector-bar">
        <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted);">
          Active Translators (${this.activeEditions.length}):
        </span>

        ${this.activeEditions.map(edId => {
          const ed = this.text.sourceEditions.find(e => e.id === edId);
          if (!ed) return "";
          return `
            <button class="edition-toggle-chip active" data-trans-id="${escapeAttr(ed.id)}" title="Click to hide translator">
              <span>✒️ ${escapeHtml(ed.name)}</span>
              ${this.activeEditions.length > 1 ? '<span style="font-size: 0.7rem; opacity: 0.7; margin-left: 2px;">✕</span>' : ""}
            </button>
          `;
        }).join("")}

        <div class="add-edition-dropdown">
          <button class="btn-add-edition" id="btn-toggle-add-trans-menu" title="Add another translation">
            <span>➕ Add Translation (${allTransEditions.length - this.activeEditions.length} more)</span>
            <span style="font-size: 0.65rem; opacity: 0.8;">▼</span>
          </button>

          <div class="add-edition-menu" id="add-trans-menu">
            <div class="add-edition-menu-header">Select Translators to Compare</div>
            ${allTransEditions.map(ed => {
              const isActive = this.activeEditions.includes(ed.id);
              return `
                <button class="edition-menu-item ${isActive ? "active" : ""}" data-toggle-trans="${escapeAttr(ed.id)}">
                  <div class="edition-menu-item-info">
                    <span class="edition-menu-item-name">✒️ ${escapeHtml(ed.name)}</span>
                    <span class="edition-menu-item-meta">${escapeHtml([ed.year, ed.format, ed.highlights].filter(Boolean).join(" • "))}</span>
                  </div>
                  <span class="edition-menu-item-check">${isActive ? "✓" : "+"}</span>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Interlinear Cards List -->
      <div class="interlinear-list">
        ${visibleSegments.map(seg => {
          const isBookmarked = StorageService.isBookmarked(this.text.id, seg.ref);
          const transMap = seg.translations || {};
          const scansionObj = this.showScansion ? ScansionService.renderSegmentScansion(seg, this.text) : null;
          const sourceHtml = renderSourceWithLexicon(seg.source, seg.vocab);

          return `
            <div class="interlinear-card" data-seg-ref="${escapeAttr(seg.ref)}">
              <div class="interlinear-card-header">
                <div class="interlinear-ref">
                  📍 Line ${escapeHtml(seg.lineNum)} (${escapeHtml(seg.ref)})
                </div>
                <div style="display: flex; gap: 0.5rem; align-items: center;">
                  <button class="btn btn-ghost btn-sm btn-bookmark" data-ref="${escapeAttr(seg.ref)}" title="Bookmark this verse">
                    ${isBookmarked ? "⭐ Saved" : "☆ Bookmark"}
                  </button>
                  <button class="btn btn-primary btn-sm btn-open-notes" data-ref="${escapeAttr(seg.ref)}">
                    <span>📜 Commentary &amp; Notes</span>
                  </button>
                </div>
              </div>

              <div class="interlinear-source-block">
                ${seg.variants && seg.variants.length > 0 ? `
                  <div style="margin-bottom: 0.4rem; display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                    <span class="pill pill-gold" style="font-size: 0.7rem;">🏛️ Apparatus Criticus:</span>
                    <span style="font-size: 0.8rem; color: var(--text-secondary);">
                      <strong>${escapeHtml(seg.variants[0].reading)}</strong> (${escapeHtml(seg.variants[0].source)}) — <em>${escapeHtml(seg.variants[0].meaning)}</em>
                    </span>
                  </div>
                ` : ""}
                ${scansionObj ? `
                  <div class="inline-scansion-line" title="${escapeAttr(scansionObj.label)}">
                    ⚡ ${scansionObj.html}
                  </div>
                ` : ""}
                <div class="interlinear-source-text" lang="${langMeta.bcp47}" dir="${langMeta.dir}">
                  ${sourceHtml}
                </div>
                ${this.showLiteral && seg.literal ? `
                  <div class="literal-gloss">
                    <strong>Literal Gloss:</strong> ${formatPoeticLines(seg.literal)}
                  </div>
                ` : ""}
              </div>

              <div class="interlinear-translations-grid">
                ${this.activeEditions.map(edId => {
                  const ed = this.text.sourceEditions.find(e => e.id === edId);
                  if (!ed) return "";

                  const rawText = transMap[edId];
                  let formattedLine;
                  if (!rawText) {
                    formattedLine = `<span style="color: var(--text-muted); font-style: italic;">[Line not aligned in this edition]</span>`;
                  } else if (this.diffMode) {
                    const otherActiveTexts = this.activeEditions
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

                  return `
                    <div class="interlinear-trans-item">
                      <div class="interlinear-trans-header">
                        <span class="interlinear-trans-author">
                          ✒️ ${escapeHtml(ed.name || edId)} ${ed.year ? "(" + escapeHtml(ed.year) + ")" : ""}
                        </span>
                        ${ed.meter ? `<span class="pill pill-verse" style="font-size: 0.65rem;">${escapeHtml(ed.meter)}</span>` : ""}
                      </div>
                      <div class="interlinear-trans-text">
                        ${formattedLine}
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;

    this._syncUrl();
    this.attachEventListeners(containerEl);

    if (scrollToSelected && this.selectedSegmentRef) {
      setTimeout(() => {
        const targetCard = containerEl.querySelector(`[data-seg-ref="${CSS.escape(this.selectedSegmentRef)}"]`);
        if (targetCard) {
          targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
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

    // Switch to Parallel View preserving section, segment, and active editions
    containerEl.querySelector("#btn-view-parallel-switch")?.addEventListener("click", () => {
      const sourceEd = this.text.sourceEditions.find(e => e.type === "source")?.id;
      const eds = sourceEd ? [sourceEd, ...this.activeEditions] : this.activeEditions;
      window.location.hash = buildStudioHash(this.text.id, {
        mode: "parallel",
        section: this.currentSection,
        segment: this.selectedSegmentRef,
        editions: eds,
        baseline: this.baselineEdition
      });
    });

    containerEl.querySelector("#btn-toggle-interlinear-diff")?.addEventListener("click", () => {
      this.diffMode = !this.diffMode;
      StorageService.updateSetting("diffHighlight", this.diffMode);
      this.render(containerEl);
    });

    containerEl.querySelector("#select-interlinear-baseline")?.addEventListener("change", (e) => {
      this.baselineEdition = e.target.value;
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-toggle-interlinear-scansion")?.addEventListener("click", () => {
      this.showScansion = !this.showScansion;
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-toggle-interlinear-literal")?.addEventListener("click", () => {
      this.showLiteral = !this.showLiteral;
      StorageService.updateSetting("showLiteralGloss", this.showLiteral);
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-interlinear-sort-year")?.addEventListener("click", () => {
      this.activeEditions = sortEditionsChronologically(this.activeEditions, this.text.sourceEditions);
      showToast("Ordered translators chronologically", "info");
      this.render(containerEl);
    });

    containerEl.querySelector("#btn-interlinear-share-card")?.addEventListener("click", () => {
      const seg = this.text.segments.find(s => s.ref === this.selectedSegmentRef) || this.text.segments[0];
      ShareCardModal.open(this.text, seg, this.activeEditions);
    });

    containerEl.querySelectorAll("[data-trans-id]").forEach(chip => {
      chip.addEventListener("click", () => {
        const id = chip.dataset.transId;
        if (this.activeEditions.length > 1) {
          this.activeEditions = this.activeEditions.filter(e => e !== id);
          this.render(containerEl);
        }
      });
    });

    const addTransBtn = containerEl.querySelector("#btn-toggle-add-trans-menu");
    const addTransMenu = containerEl.querySelector("#add-trans-menu");
    if (addTransBtn && addTransMenu) {
      addTransBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        addTransMenu.classList.toggle("open");
      });
      const closeMenu = (evt) => {
        if (!addTransMenu.contains(evt.target) && !addTransBtn.contains(evt.target)) {
          addTransMenu.classList.remove("open");
        }
      };
      document.addEventListener("click", closeMenu);
      this._cleanupFns.push(() => document.removeEventListener("click", closeMenu));
    }

    containerEl.querySelectorAll("[data-toggle-trans]").forEach(item => {
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = item.dataset.toggleTrans;
        if (this.activeEditions.includes(id)) {
          if (this.activeEditions.length > 1) {
            this.activeEditions = this.activeEditions.filter(e => e !== id);
          }
        } else {
          this.activeEditions.push(id);
        }
        this.render(containerEl);
      });
    });

    containerEl.querySelectorAll(".btn-open-notes").forEach(btn => {
      btn.addEventListener("click", () => {
        this.navigateToSegment(containerEl, btn.dataset.ref);
      });
    });

    containerEl.querySelectorAll(".btn-bookmark").forEach(btn => {
      btn.addEventListener("click", () => {
        const ref = btn.dataset.ref;
        const bookmarked = StorageService.toggleBookmark({
          textId: this.text.id,
          textTitle: this.text.title,
          segmentRef: ref
        });
        btn.textContent = bookmarked ? "⭐ Saved" : "☆ Bookmark";
        showToast(bookmarked ? `Bookmarked ${this.text.title} (${ref})` : "Removed bookmark", "success");
      });
    });

    attachLexiconPopovers(containerEl);
  }
};
