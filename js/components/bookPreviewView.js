// Convivium Book-Page Continuous Preview ("Page Feel" Mode)
// Stitches aligned segments into two side-by-side naturally typeset book spreads
// with reading-feel pacing stats, Web Speech "Ear Test" audio preview, Reading List picker, and Share Card export.

import { AUTHORS } from "../data/authors.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { RecommendationService } from "../services/recommendation.js";
import { AudioService } from "../services/audio.js";
import { ExternalLinksService } from "../services/externalLinks.js";
import { ShareCardModal } from "./shareCardModal.js";
import { escapeHtml, escapeAttr, formatPoeticLines, showToast } from "../services/utils.js";
import { buildStudioHash, syncStudioUrlSilently, resolveSectionId } from "../services/studioHelpers.js";

export const BookPreviewView = {
  text: null,
  textId: null,
  leftEdId: "",
  rightEdId: "",
  currentSection: null,
  _cleanupFns: [],

  destroy() {
    AudioService.stop();
    this._cleanupFns.forEach(fn => fn());
    this._cleanupFns = [];
  },

  async loadAndRender(containerEl, textId, routeParams = new URLSearchParams()) {
    this.destroy();
    this.textId = textId;
    containerEl.innerHTML = `<div class="studio-loading"><div style="font-size:2rem;">📖</div><div>Typesetting book pages…</div></div>`;

    const loaded = await CorpusLoader.loadTextById(textId);
    if (this.textId !== textId) return;
    this.text = loaded;

    if (!this.text) {
      containerEl.innerHTML = `<div style="padding:2rem;text-align:center;">Text not found. <a href="#/catalog" class="btn btn-secondary btn-sm">Return to Catalog</a></div>`;
      return;
    }

    const transEds = (this.text.sourceEditions || []).filter(e => e.type === "translation");
    const reqEds = (routeParams.get("editions") || "")
      .split(",")
      .map(s => s.trim())
      .filter(id => transEds.some(e => e.id === id));

    this.leftEdId = reqEds[0] || (transEds.some(e => e.id === this.leftEdId) ? this.leftEdId : transEds[0]?.id || "");
    this.rightEdId = reqEds[1] || (transEds.some(e => e.id === this.rightEdId && e.id !== this.leftEdId)
      ? this.rightEdId
      : (transEds.find(e => e.id !== this.leftEdId)?.id || transEds[0]?.id || ""));

    this.currentSection = resolveSectionId(this.text, routeParams.get("section") || "", routeParams.get("segment") || "", this.currentSection);
    this.render(containerEl);
  },

  _syncUrl() {
    syncStudioUrlSilently(this.text.id, {
      mode: "book",
      section: this.currentSection,
      editions: [this.leftEdId, this.rightEdId].filter(Boolean)
    });
  },

  render(containerEl) {
    if (!this.text) return;
    this.destroy();

    const author = AUTHORS.find(a => a.id === this.text.authorId);
    const authorName = author ? author.name : this.text.authorId;
    const transEds = (this.text.sourceEditions || []).filter(e => e.type === "translation");
    const allTransIds = transEds.map(e => e.id);

    const hasSections = this.text.sections && this.text.sections.length > 1;
    let visibleSegments = this.text.segments || [];
    if (hasSections && this.currentSection) {
      const sec = this.text.sections.find(s => s.id === this.currentSection);
      if (sec) {
        const refSet = new Set(sec.segmentRefs);
        visibleSegments = visibleSegments.filter(s => refSet.has(s.ref));
      }
    }

    const chosen = StorageService.getChosenEdition(this.text.id);
    const tasteProfile = RecommendationService.computeUserTasteProfile(CorpusLoader.getManifest());
    const badgesMap = RecommendationService.computeBestForBadges(this.text);

    const renderBookPage = (side, edId) => {
      const ed = transEds.find(e => e.id === edId);
      if (!ed) return `<div class="book-page-card"><p style="color:var(--text-muted);">No translation selected.</p></div>`;

      const profile = RecommendationService.profileEdition(ed, this.text);
      const feel = RecommendationService.computeReadingFeel(ed.id, visibleSegments, allTransIds);
      const tasteMatch = RecommendationService.scoreTasteMatch(ed, tasteProfile, this.text);
      const badges = badgesMap.get(ed.id) || [];
      const isChosen = chosen && chosen.editionId === ed.id;
      const audioInfo = AudioService.getAudiobookInfo(this.text.id, ed);
      const acquireLinks = ExternalLinksService.getAcquireEditionLinks(ed, this.text).slice(0, 3);

      const isProse = /prose/i.test(ed.format || "");
      const lines = visibleSegments.map(s => s.translations?.[ed.id] || "").filter(Boolean);
      const bodyHtml = isProse
        ? `<p class="book-prose-paragraph book-dropcap">${lines.map(l => escapeHtml(l.replace(/\s*\/\s*/g, " "))).join(" ")}</p>`
        : `<div class="book-verse-stanza">${lines.map((l, idx) => `<div class="book-verse-line ${idx === 0 ? "book-dropcap-line" : ""}">${formatPoeticLines(l)}</div>`).join("")}</div>`;

      const lenDelta = feel.relativeLengthPct === 0
        ? "Average length"
        : feel.relativeLengthPct > 0
          ? `+${feel.relativeLengthPct}% longer`
          : `${feel.relativeLengthPct}% shorter`;

      return `
        <article class="book-page-card ${isChosen ? "book-page-chosen" : ""}" data-book-side="${side}">
          <div class="book-page-topbar">
            <div style="flex:1; min-width:180px;">
              <label for="book-select-${side}" style="font-size:0.7rem; text-transform:uppercase; font-weight:700; color:var(--text-muted); display:block; margin-bottom:0.2rem;">
                ${side === "left" ? "Left Page Edition" : "Right Page Edition"}
              </label>
              <select id="book-select-${side}" class="arena-select" style="width:100%; max-width:none;">
                ${transEds.map(opt => `
                  <option value="${escapeAttr(opt.id)}" ${opt.id === ed.id ? "selected" : ""}>
                    ${escapeHtml(opt.name)} (${escapeHtml(opt.format || "Verse")})
                  </option>
                `).join("")}
              </select>
            </div>
            <div style="display:flex; gap:0.35rem; align-items:center; flex-wrap:wrap;">
              ${AudioService.isSupported() ? `
                <button type="button" class="btn btn-secondary btn-sm btn-book-listen" data-side="${side}" data-ed-id="${escapeAttr(ed.id)}" title="Hear this translation read aloud">
                  🔊 Listen
                </button>
              ` : ""}
              <button type="button" class="btn ${isChosen ? "btn-primary" : "btn-secondary"} btn-sm btn-pick-edition" data-ed-id="${escapeAttr(ed.id)}">
                ${isChosen ? "✓ My Chosen Edition" : "☆ Pick to Read"}
              </button>
            </div>
          </div>

          <!-- Badges & Taste Match -->
          <div class="card-meta" style="margin-bottom:0.75rem;">
            <span class="pill pill-gold">${escapeHtml(ed.year || "")}</span>
            <span class="pill pill-verse">${escapeHtml(ed.format || "Verse")}</span>
            ${profile.isPublicDomain ? `<span class="pill pill-commentary">Free Public Domain</span>` : ""}
            ${badges.map(b => `<span class="pill pill-sample" title="${escapeAttr(b.reason)}">${b.icon} ${escapeHtml(b.badge)}</span>`).join("")}
            ${tasteMatch !== null ? `<span class="pill pill-notes">✨ ${tasteMatch}% Taste Match</span>` : ""}
          </div>

          <!-- Reading-Feel Pacing Strip -->
          <div class="reading-feel-strip">
            <div><span>Words</span><strong>${feel.totalWords}</strong></div>
            <div><span>Pacing</span><strong>${escapeHtml(lenDelta)}</strong></div>
            <div><span>Avg Sentence</span><strong>${feel.avgSentenceWords}w</strong></div>
            <div><span>Modernity</span><strong>${profile.modernity}/100</strong></div>
          </div>

          <!-- Realistic Book Spread -->
          <div class="book-page-sheet">
            <div class="book-running-header">
              <span>${escapeHtml(authorName.toUpperCase())}</span>
              <span>${escapeHtml(this.text.title.toUpperCase())}</span>
            </div>
            <div class="book-page-body">
              ${bodyHtml || `<p style="color:var(--text-muted); font-style:italic;">No aligned text in this section.</p>`}
            </div>
            <div class="book-running-footer">
              <span>${escapeHtml(ed.name)}</span>
              ${audioInfo ? `<span>🎧 Audio: ${escapeHtml(audioInfo.narrator)}</span>` : ""}
            </div>
          </div>

          <!-- Direct Acquire Links -->
          <div class="book-acquire-bar">
            <span style="font-size:0.75rem; font-weight:700; color:var(--text-muted); text-transform:uppercase;">Get This Edition:</span>
            <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
              ${acquireLinks.map(l => `
                <a href="${l.url}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" style="border:1px solid var(--border-subtle); font-size:0.76rem;">
                  ${l.icon} ${escapeHtml(l.label)} ↗
                </a>
              `).join("")}
            </div>
          </div>
        </article>
      `;
    };

    const parallelHash = buildStudioHash(this.text.id, {
      mode: "parallel",
      section: this.currentSection,
      editions: [this.text.sourceEditions.find(e => e.type === "source")?.id, this.leftEdId, this.rightEdId].filter(Boolean)
    });
    const interlinearHash = buildStudioHash(this.text.id, {
      mode: "interlinear",
      section: this.currentSection,
      editions: [this.leftEdId, this.rightEdId].filter(Boolean)
    });

    containerEl.innerHTML = `
      <div class="studio-toolbar">
        <div class="studio-title-block">
          <a href="#/texts/${encodeURIComponent(this.text.id)}" class="back-btn">&larr; Overview</a>
          <div>
            <div class="studio-work-title">${escapeHtml(this.text.title)} <span style="font-size:0.88rem; color:var(--text-muted); font-weight:normal;">— Book-Page Preview</span></div>
            <div class="studio-work-author">${escapeHtml(authorName)} • Compare continuous reading feel side-by-side</div>
          </div>
        </div>

        <div class="studio-controls-group">
          <div class="toggle-group">
            <a href="${parallelHash}" class="toggle-btn" title="Line-by-line parallel grid"><span>⫼</span> Parallel</a>
            <a href="${interlinearHash}" class="toggle-btn" title="Stacked interlinear cards"><span>☰</span> Interlinear</a>
            <button class="toggle-btn active" type="button" title="Continuous book-page spread"><span>📖</span> Page Feel</button>
          </div>

          <a href="#/matchmaker/${encodeURIComponent(this.text.id)}" class="btn btn-secondary btn-sm">
            <span>🎯</span> 60s Matchmaker
          </a>

          <button type="button" class="btn btn-secondary btn-sm" id="btn-book-share-card">
            <span>🃏</span> Share Card
          </button>
        </div>
      </div>

      ${hasSections ? `
        <div class="passage-nav-bar" style="margin-bottom: var(--space-md); border-radius: var(--radius-md);">
          <span class="passage-nav-label">📜 Passage:</span>
          <select id="book-section-select" class="arena-select" style="max-width: 420px; flex:1;">
            ${this.text.sections.map((sec, i) => `
              <option value="${escapeAttr(sec.id)}" ${sec.id === this.currentSection ? "selected" : ""}>
                ${i + 1}. ${escapeHtml(sec.title)}
              </option>
            `).join("")}
          </select>
        </div>
      ` : ""}

      <div class="book-spread-grid">
        ${renderBookPage("left", this.leftEdId)}
        ${renderBookPage("right", this.rightEdId)}
      </div>
    `;

    this._syncUrl();

    containerEl.querySelector("#book-select-left")?.addEventListener("change", (e) => {
      this.leftEdId = e.target.value;
      this.render(containerEl);
    });

    containerEl.querySelector("#book-select-right")?.addEventListener("change", (e) => {
      this.rightEdId = e.target.value;
      this.render(containerEl);
    });

    containerEl.querySelector("#book-section-select")?.addEventListener("change", (e) => {
      this.currentSection = e.target.value;
      this.render(containerEl);
    });

    containerEl.querySelectorAll(".btn-book-listen").forEach(btn => {
      btn.addEventListener("click", () => {
        const edId = btn.dataset.edId;
        const side = btn.dataset.side;
        const textToRead = visibleSegments.map(s => s.translations?.[edId] || "").filter(Boolean).join(". ");
        const key = `book:${side}:${edId}`;
        const resetBtns = () => {
          containerEl.querySelectorAll(".btn-book-listen").forEach(b => {
            b.textContent = "🔊 Listen";
            b.classList.remove("active");
          });
        };
        AudioService.toggleSpeak(key, textToRead, {
          onStart: () => {
            resetBtns();
            btn.textContent = "⏹ Stop";
            btn.classList.add("active");
          },
          onEnd: resetBtns
        });
      });
    });

    containerEl.querySelectorAll(".btn-pick-edition").forEach(btn => {
      btn.addEventListener("click", () => {
        const ed = transEds.find(e => e.id === btn.dataset.edId);
        if (!ed) return;
        StorageService.setChosenEdition({
          textId: this.text.id,
          textTitle: this.text.title,
          editionId: ed.id,
          editionName: ed.name,
          year: ed.year || "",
          isbn: ed.isbn || ""
        });
        showToast(`Saved "${ed.name}" as your chosen edition for ${this.text.title}!`, "success");
        this.render(containerEl);
      });
    });

    containerEl.querySelector("#btn-book-share-card")?.addEventListener("click", () => {
      const seg = visibleSegments[0] || this.text.segments[0];
      ShareCardModal.open(this.text, seg, [this.leftEdId, this.rightEdId].filter(Boolean));
    });
  }
};
