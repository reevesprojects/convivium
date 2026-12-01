// Convivium 60-Second "Find My Translation" Blind Matchmaker Wizard
// Guides a reader through 4–5 anonymized passages of a chosen work and recommends
// their #1 and #2 best-fit translations with plain-English reasoning and direct acquire links.

import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { RecommendationService } from "../services/recommendation.js";
import { AudioService } from "../services/audio.js";
import { ExternalLinksService } from "../services/externalLinks.js";
import { ShareCardModal } from "./shareCardModal.js";
import { escapeHtml, escapeAttr, formatPoeticLines, getLanguageMeta, showToast } from "../services/utils.js";

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const MatchmakerView = {
  text: null,
  stage: "setup", // "setup" | "quiz" | "results"
  prefFormat: "any", // "any" | "verse" | "prose"
  prefEra: "any",    // "any" | "modern" | "public-domain"
  rounds: [],        // Array<{ segment, candidates: Edition[] }>
  currentRound: 0,
  scores: {},        // editionId -> points
  picks: [],         // Array<{ ref, editionId }>

  destroy() {
    AudioService.stop();
  },

  async render(containerEl, textId = "") {
    this.destroy();
    const manifest = CorpusLoader.getManifest().filter(
      t => (t.sourceEditions || []).filter(e => e.type === "translation").length >= 3
    );

    const chosenId = textId || manifest[0]?.id || "homer-odyssey";
    containerEl.innerHTML = `<div class="studio-loading"><div style="font-size:2rem;">🎯</div><div>Preparing Translation Matchmaker…</div></div>`;

    this.text = await CorpusLoader.loadTextById(chosenId);
    this.stage = "setup";
    this.currentRound = 0;
    this.scores = {};
    this.picks = [];
    this._paint(containerEl, manifest);
  },

  _buildRounds() {
    const allTrans = (this.text.sourceEditions || []).filter(e => e.type === "translation");
    let pool = allTrans.filter(ed => {
      const p = RecommendationService.profileEdition(ed);
      if (this.prefFormat === "verse" && !p.isVerse) return false;
      if (this.prefFormat === "prose" && p.isVerse) return false;
      if (this.prefEra === "modern" && p.yearNum < 1950) return false;
      if (this.prefEra === "public-domain" && !p.isPublicDomain) return false;
      return true;
    });

    if (pool.length < 2) {
      pool = allTrans;
      showToast("Broadened edition pool so you have enough translations to compare", "info");
    }

    const validSegs = (this.text.segments || []).filter(
      s => pool.filter(ed => s.translations?.[ed.id]).length >= 2
    );

    // Pick up to 5 well-spaced segments across the work
    const maxRounds = Math.min(5, validSegs.length);
    const chosenSegs = [];
    if (validSegs.length <= maxRounds) {
      chosenSegs.push(...validSegs);
    } else {
      for (let i = 0; i < maxRounds; i++) {
        const idx = Math.floor((i * (validSegs.length - 1)) / Math.max(1, maxRounds - 1));
        if (!chosenSegs.includes(validSegs[idx])) chosenSegs.push(validSegs[idx]);
      }
    }

    this.scores = {};
    pool.forEach(ed => { this.scores[ed.id] = 0; });
    this.picks = [];
    this.currentRound = 0;

    // Ensure every candidate appears fairly across the rounds (3–4 options per round)
    this.rounds = chosenSegs.map(seg => {
      const avail = shuffle(pool.filter(ed => seg.translations?.[ed.id]));
      return {
        segment: seg,
        candidates: avail.slice(0, Math.min(4, avail.length))
      };
    });
  },

  _paint(containerEl, manifest = CorpusLoader.getManifest().filter(t => (t.sourceEditions || []).filter(e => e.type === "translation").length >= 3)) {
    AudioService.stop();
    if (!this.text) {
      containerEl.innerHTML = `<div style="padding:3rem;text-align:center;"><h3>Work Not Found</h3><a href="#/catalog" class="btn btn-secondary">Back to Catalog</a></div>`;
      return;
    }

    if (this.stage === "setup") {
      this._renderSetup(containerEl, manifest);
    } else if (this.stage === "quiz") {
      this._renderQuizRound(containerEl, manifest);
    } else {
      this._renderResults(containerEl, manifest);
    }
  },

  _renderSetup(containerEl, manifest) {
    const transCount = (this.text.sourceEditions || []).filter(e => e.type === "translation").length;

    containerEl.innerHTML = `
      <div class="matchmaker-shell">
        <div class="arena-header">
          <div>
            <h1 class="arena-title">🎯 Find My Translation</h1>
            <p class="arena-subtitle">
              A 60-second blind taste test to find the exact translation you'll love reading cover-to-cover.
            </p>
          </div>
          <a href="#/texts/${encodeURIComponent(this.text.id)}" class="btn btn-secondary btn-sm">&larr; Work Overview</a>
        </div>

        <div class="card" style="padding: 1.75rem;">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem; margin-bottom: 1.75rem;">
            <div>
              <label for="mm-work-select" style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:0.4rem;">
                1. Which Work Are You Picking?
              </label>
              <select id="mm-work-select" class="arena-select" style="width:100%; max-width:none; padding:0.55rem 0.75rem;">
                ${manifest.map(t => `
                  <option value="${escapeAttr(t.id)}" ${t.id === this.text.id ? "selected" : ""}>
                    ${escapeHtml(t.title)} (${t.sourceEditions.filter(e => e.type === "translation").length} translations)
                  </option>
                `).join("")}
              </select>
            </div>

            <div>
              <span style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:0.4rem;">
                2. Preferred Form
              </span>
              <div class="toggle-group">
                <button type="button" class="toggle-btn ${this.prefFormat === "any" ? "active" : ""}" data-mm-fmt="any">Either</button>
                <button type="button" class="toggle-btn ${this.prefFormat === "verse" ? "active" : ""}" data-mm-fmt="verse">Verse</button>
                <button type="button" class="toggle-btn ${this.prefFormat === "prose" ? "active" : ""}" data-mm-fmt="prose">Prose</button>
              </div>
            </div>

            <div>
              <span style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:0.4rem;">
                3. Era / Availability
              </span>
              <div class="toggle-group">
                <button type="button" class="toggle-btn ${this.prefEra === "any" ? "active" : ""}" data-mm-era="any">All Eras</button>
                <button type="button" class="toggle-btn ${this.prefEra === "modern" ? "active" : ""}" data-mm-era="modern">Modern (1950+)</button>
                <button type="button" class="toggle-btn ${this.prefEra === "public-domain" ? "active" : ""}" data-mm-era="public-domain">Free PD</button>
              </div>
            </div>
          </div>

          <div style="background:var(--accent-surface); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:1rem 1.25rem; margin-bottom:1.5rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
            <div>
              <strong style="font-family:var(--font-title); font-size:1.05rem;">${escapeHtml(this.text.title)} (${escapeHtml(this.text.originalTitle)})</strong>
              <div style="font-size:0.85rem; color:var(--text-secondary);">
                Comparing ${transCount} translations across up to 5 blind passages. Translators stay hidden until the final reveal.
              </div>
            </div>
            <button type="button" class="btn btn-primary" id="btn-mm-start">🚀 Start 60-Second Quiz &raquo;</button>
          </div>
        </div>
      </div>
    `;

    containerEl.querySelector("#mm-work-select")?.addEventListener("change", (e) => {
      window.location.hash = `#/matchmaker/${encodeURIComponent(e.target.value)}`;
    });

    containerEl.querySelectorAll("[data-mm-fmt]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.prefFormat = btn.dataset.mmFmt;
        this._paint(containerEl, manifest);
      });
    });

    containerEl.querySelectorAll("[data-mm-era]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.prefEra = btn.dataset.mmEra;
        this._paint(containerEl, manifest);
      });
    });

    containerEl.querySelector("#btn-mm-start")?.addEventListener("click", () => {
      this._buildRounds();
      if (this.rounds.length === 0) {
        showToast("Not enough aligned passages for this work", "warning");
        return;
      }
      this.stage = "quiz";
      this._paint(containerEl, manifest);
    });
  },

  _renderQuizRound(containerEl, manifest) {
    const round = this.rounds[this.currentRound];
    const seg = round.segment;
    const langMeta = getLanguageMeta(this.text.language);
    const pct = Math.round(((this.currentRound) / this.rounds.length) * 100);
    const labels = ["A", "B", "C", "D"];

    containerEl.innerHTML = `
      <div class="matchmaker-shell">
        <div class="matchmaker-progress-wrap">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; color:var(--text-secondary); margin-bottom:0.35rem;">
            <span><strong>${escapeHtml(this.text.title)}</strong> — Round ${this.currentRound + 1} of ${this.rounds.length}</span>
            <span>Pick the version you'd most enjoy reading for 300 pages</span>
          </div>
          <div class="matchmaker-progress-track">
            <div class="matchmaker-progress-fill" style="width:${Math.max(8, pct)}%;"></div>
          </div>
        </div>

        <div class="arena-context-strip">
          <span class="arena-ref-badge">📍 ${escapeHtml(seg.ref)}</span>
          <span class="arena-source-text" lang="${langMeta.bcp47}" dir="${langMeta.dir}">${formatPoeticLines(seg.source)}</span>
        </div>

        <div class="matchmaker-options-grid">
          ${round.candidates.map((ed, idx) => `
            <div class="arena-card matchmaker-option-card">
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span class="arena-anon-badge">Option ${labels[idx]}</span>
                ${AudioService.isSupported() ? `
                  <button type="button" class="btn btn-ghost btn-sm btn-mm-listen" data-cand-idx="${idx}" title="Hear Option ${labels[idx]} aloud">
                    🔊 Listen
                  </button>
                ` : ""}
              </div>
              <blockquote class="arena-passage">${formatPoeticLines(seg.translations[ed.id])}</blockquote>
              <button type="button" class="btn arena-vote-btn btn-mm-pick" data-cand-idx="${idx}">
                ✓ I Prefer Option ${labels[idx]}
              </button>
            </div>
          `).join("")}
        </div>
      </div>
    `;

    containerEl.querySelectorAll(".btn-mm-listen").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.candIdx, 10);
        const ed = round.candidates[idx];
        const key = `mm:${this.currentRound}:${idx}`;
        const reset = () => containerEl.querySelectorAll(".btn-mm-listen").forEach(b => { b.textContent = "🔊 Listen"; });
        AudioService.toggleSpeak(key, seg.translations[ed.id], {
          onStart: () => { reset(); btn.textContent = "⏹ Stop"; },
          onEnd: reset
        });
      });
    });

    containerEl.querySelectorAll(".btn-mm-pick").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.candIdx, 10);
        const winner = round.candidates[idx];
        this.scores[winner.id] = (this.scores[winner.id] || 0) + 2;
        this.picks.push({ ref: seg.ref, editionId: winner.id });

        // Also update Arena ELO quietly against the other candidates in this round
        round.candidates.forEach(other => {
          if (other.id !== winner.id) {
            StorageService.recordArenaResult(this.text.id, winner.id, other.id);
          }
        });

        if (this.currentRound + 1 < this.rounds.length) {
          this.currentRound++;
          this._paint(containerEl, manifest);
        } else {
          this.stage = "results";
          this._paint(containerEl, manifest);
        }
      });
    });
  },

  _renderResults(containerEl, manifest) {
    // Score every edition by direct wins + style similarity to the user's picks
    const pickedProfiles = this.picks
      .map(pk => this.text.sourceEditions.find(e => e.id === pk.editionId))
      .filter(Boolean)
      .map(ed => RecommendationService.profileEdition(ed, this.text));

    const avgPick = {
      modernity: Math.round(pickedProfiles.reduce((s, p) => s + p.modernity, 0) / Math.max(1, pickedProfiles.length)),
      poeticity: Math.round(pickedProfiles.reduce((s, p) => s + p.poeticity, 0) / Math.max(1, pickedProfiles.length)),
      fidelity: Math.round(pickedProfiles.reduce((s, p) => s + p.fidelity, 0) / Math.max(1, pickedProfiles.length)),
      concision: Math.round(pickedProfiles.reduce((s, p) => s + p.concision, 0) / Math.max(1, pickedProfiles.length))
    };

    const transEds = (this.text.sourceEditions || []).filter(e => e.type === "translation");
    const ranked = transEds.map(ed => {
      const directWins = this.picks.filter(p => p.editionId === ed.id).length;
      const sim = RecommendationService.scoreTasteMatch(ed, avgPick, this.text) || 70;
      const fitPct = Math.min(99, Math.round(sim * 0.65 + (directWins / Math.max(1, this.picks.length)) * 45));
      return { ed, directWins, fitPct, profile: RecommendationService.profileEdition(ed, this.text) };
    }).sort((a, b) => b.directWins - a.directWins || b.fitPct - a.fitPct);

    const top = ranked[0];
    const runnerUp = ranked[1];
    const acquireLinks = ExternalLinksService.getAcquireEditionLinks(top.ed, this.text);

    const reasons = [];
    if (avgPick.modernity >= 65) reasons.push("crisp, accessible modern English");
    else if (avgPick.modernity <= 42) reasons.push("elevated, classical historical cadence");
    if (avgPick.poeticity >= 65) reasons.push("strong poetic rhythm");
    else if (avgPick.poeticity <= 40) reasons.push("smooth narrative prose");
    if (avgPick.concision >= 65) reasons.push("brisk pacing");
    if (avgPick.fidelity >= 70) reasons.push("close fidelity to the original");

    const bookHash = `#/compare/${encodeURIComponent(this.text.id)}?mode=book&editions=${encodeURIComponent([top.ed.id, runnerUp?.ed.id].filter(Boolean).join(","))}`;

    containerEl.innerHTML = `
      <div class="matchmaker-shell">
        <div class="card matchmaker-verdict-card">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
            <span class="pill pill-gold" style="font-size:0.8rem;">🏆 Your #1 Translation Match (${top.fitPct}% Fit)</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-mm-retake">🔄 Retake Quiz</button>
          </div>

          <h1 style="font-family:var(--font-title); font-size:2rem; margin-bottom:0.35rem;">
            ${escapeHtml(top.ed.name)}
          </h1>
          <p style="font-size:1rem; color:var(--text-secondary); margin-bottom:1rem;">
            ${escapeHtml(top.ed.highlights || `${top.ed.format || "Verse"} translation (${top.ed.year || ""})`)}
          </p>

          <div style="background:var(--bg-secondary); border-radius:var(--radius-md); padding:0.9rem 1.1rem; margin-bottom:1.25rem; font-size:0.92rem;">
            <strong>Why this matches you:</strong> Across ${this.picks.length} blind rounds, you gravitated toward
            <em>${reasons.length ? reasons.join(", ") : "a balanced, readable literary voice"}</em>.
          </div>

          <div style="display:flex; gap:0.65rem; flex-wrap:wrap; margin-bottom:1.25rem;">
            <button type="button" class="btn btn-primary" id="btn-mm-save-top">
              ✓ Save as My Chosen Edition
            </button>
            <a href="${bookHash}" class="btn btn-secondary">
              📖 Compare #1 vs #2 in Book Preview
            </a>
            <button type="button" class="btn btn-secondary" id="btn-mm-share">
              🃏 Share My Verdict Card
            </button>
          </div>

          <div class="book-acquire-bar" style="padding-top:0.85rem; border-top:1px solid var(--border-subtle);">
            <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted);">Get ${escapeHtml(top.ed.name)}:</span>
            <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
              ${acquireLinks.map(l => `
                <a href="${l.url}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
                  ${l.icon} ${escapeHtml(l.label)} ↗
                </a>
              `).join("")}
            </div>
          </div>
        </div>

        ${runnerUp ? `
          <div class="card" style="padding:1.25rem;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
              <div>
                <span class="pill pill-commentary" style="margin-bottom:0.35rem;">🥈 Runner-Up (${runnerUp.fitPct}% Fit)</span>
                <h3 style="font-family:var(--font-title); font-size:1.25rem;">${escapeHtml(runnerUp.ed.name)}</h3>
                <div style="font-size:0.85rem; color:var(--text-muted);">${escapeHtml(runnerUp.ed.highlights || runnerUp.ed.format || "")}</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-mm-save-runner">☆ Pick Runner-Up Instead</button>
            </div>
          </div>
        ` : ""}
      </div>
    `;

    containerEl.querySelector("#btn-mm-retake")?.addEventListener("click", () => {
      this.stage = "setup";
      this._paint(containerEl, manifest);
    });

    containerEl.querySelector("#btn-mm-save-top")?.addEventListener("click", () => {
      StorageService.setChosenEdition({
        textId: this.text.id,
        textTitle: this.text.title,
        editionId: top.ed.id,
        editionName: top.ed.name,
        year: top.ed.year || "",
        isbn: top.ed.isbn || ""
      });
      showToast(`Saved "${top.ed.name}" to your Reading List!`, "success");
    });

    containerEl.querySelector("#btn-mm-save-runner")?.addEventListener("click", () => {
      if (!runnerUp) return;
      StorageService.setChosenEdition({
        textId: this.text.id,
        textTitle: this.text.title,
        editionId: runnerUp.ed.id,
        editionName: runnerUp.ed.name,
        year: runnerUp.ed.year || "",
        isbn: runnerUp.ed.isbn || ""
      });
      showToast(`Saved "${runnerUp.ed.name}" to your Reading List!`, "success");
    });

    containerEl.querySelector("#btn-mm-share")?.addEventListener("click", () => {
      const seg = this.rounds[0]?.segment || this.text.segments[0];
      const eds = [top.ed.id, runnerUp?.ed.id].filter(Boolean);
      ShareCardModal.open(this.text, seg, eds, top.ed.id);
    });
  }
};
