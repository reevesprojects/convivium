// Convivium — Translation Arena
// Blind pairwise battle between two anonymous translations with true Random Mode,
// zero pre-vote DOM identity leakage, poetic line formatting, and direct Studio jump.

import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { escapeHtml, escapeAttr, formatPoeticLines, getLanguageMeta, showToast } from "../services/utils.js";

function getArenaManifest() {
  return CorpusLoader.getManifest().filter(
    t => (t.sourceEditions || []).filter(e => e.type === "translation").length >= 2
  );
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickSegment(text) {
  const segs = (text.segments || []).filter(
    s => s.translations && Object.keys(s.translations).length >= 2
  );
  if (!segs.length) return null;
  return segs[Math.floor(Math.random() * segs.length)];
}

export const ArenaView = {
  lockedTextId: "", // "" = genuine Random mode; non-empty = pinned to specific work
  text: null,
  segment: null,
  edA: null,
  edB: null,
  voted: false,
  winnerSlot: null, // "A" | "B"

  async newMatchup(preferTextId = "") {
    this.lockedTextId = preferTextId || "";
    this.voted = false;
    this.winnerSlot = null;

    const allMeta = getArenaManifest();
    if (!allMeta.length) {
      this.text = null;
      return;
    }

    const candidates = this.lockedTextId
      ? allMeta.filter(t => t.id === this.lockedTextId)
      : allMeta;
    const chosenMeta = (candidates.length ? candidates : allMeta)[
      Math.floor(Math.random() * (candidates.length || allMeta.length))
    ];

    this.text = await CorpusLoader.loadTextById(chosenMeta.id);
    if (!this.text) return;

    this.segment = pickSegment(this.text);
    if (!this.segment) {
      this.text = null;
      return;
    }

    const transEditions = shuffle(
      this.text.sourceEditions.filter(
        e => e.type === "translation" && this.segment.translations[e.id]
      )
    );
    [this.edA, this.edB] = transEditions;
  },

  async render(containerEl, preferTextId = "") {
    containerEl.innerHTML = `
      <div class="studio-loading">
        <div style="font-size: 2rem;">⚔️</div>
        <div>Preparing blind translation matchup…</div>
      </div>`;
    await this.newMatchup(preferTextId);
    this._paint(containerEl);
  },

  _paint(containerEl) {
    const ratings = StorageService.getArenaRatings();
    const leaderboard = this._buildLeaderboard(ratings);
    const arenaWorks = getArenaManifest();

    if (!this.text || !this.segment) {
      containerEl.innerHTML = `
        <div style="max-width:720px;margin:0 auto;text-align:center;padding:4rem 1rem;">
          <h2 style="font-family:var(--font-title);font-size:2rem;margin-bottom:1rem;">⚔️ Translation Arena</h2>
          <p style="color:var(--text-muted);">No texts with multiple translations found.
          <a href="#/catalog" class="btn btn-primary" style="margin-top:1rem;display:inline-block;">Browse Library</a></p>
        </div>`;
      return;
    }

    const textA = this.segment.translations[this.edA.id] || "";
    const textB = this.segment.translations[this.edB.id] || "";
    const sourceEd = this.text.sourceEditions.find(e => e.type === "source");
    const langMeta = getLanguageMeta(this.text.language);

    containerEl.innerHTML = `
      <div class="arena-shell" id="arena-shell">

        <div class="arena-header">
          <div class="arena-title-block">
            <h1 class="arena-title">⚔️ Translation Arena</h1>
            <p class="arena-subtitle">
              Which translation speaks to you? Translators remain completely anonymous until you vote.
            </p>
          </div>
          <div class="arena-header-actions">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <label for="arena-text-select" style="font-size:0.8rem;color:var(--text-muted);white-space:nowrap;">
                📖 Work:
              </label>
              <select id="arena-text-select" class="arena-select">
                <option value="" ${this.lockedTextId === "" ? "selected" : ""}>🎲 Random work (${arenaWorks.length})</option>
                ${arenaWorks.map(t => `
                  <option value="${escapeAttr(t.id)}" ${this.lockedTextId === t.id ? "selected" : ""}>
                    ${escapeHtml(t.title)}
                  </option>`).join("")}
              </select>
            </div>
            <button class="btn btn-secondary btn-sm" id="arena-next-btn">🔀 Skip / New Matchup</button>
            <button class="btn btn-ghost btn-sm" id="arena-reset-btn">🗑️ Reset Ratings</button>
          </div>
        </div>

        <div class="arena-context-strip">
          <span class="arena-work-badge">${escapeHtml(this.text.title)} &mdash; <em>${escapeHtml(this.text.originalTitle)}</em></span>
          <span class="arena-ref-badge">📍 ${escapeHtml(this.segment.ref)}</span>
          ${sourceEd ? `<span class="arena-source-text" lang="${langMeta.bcp47}" dir="${langMeta.dir}">${formatPoeticLines(this.segment.source)}</span>` : ""}
        </div>

        <div class="arena-battle-grid" id="arena-battle-grid">
          ${this._renderCard("A", textA)}
          <div class="arena-vs-divider"><span class="arena-vs-label">VS</span></div>
          ${this._renderCard("B", textB)}
        </div>

        <div class="arena-result" id="arena-result" style="display:${this.voted ? "flex" : "none"}">
          ${this.voted ? this._renderResult() : ""}
        </div>

        <div class="arena-leaderboard-section">
          <div class="arena-leaderboard-header">
            <h2 class="arena-leaderboard-title">🏆 Leaderboard &mdash; ${escapeHtml(this.text.title)}</h2>
            <span style="font-size:0.8rem;color:var(--text-muted);">ELO-ranked by your blind votes</span>
          </div>
          ${leaderboard.length ? `
            <div class="arena-leaderboard-grid">
              ${leaderboard.map((item, i) => `
                <div class="arena-lb-row ${i === 0 ? "rank-1" : i === 1 ? "rank-2" : i === 2 ? "rank-3" : ""}">
                  <span class="rank-badge">${["🥇", "🥈", "🥉"][i] || "#" + (i + 1)}</span>
                  <div class="lb-ed-info">
                    <span class="lb-ed-name">${escapeHtml(item.name)}</span>
                    <span class="lb-ed-year">${escapeHtml(item.year || "")}</span>
                  </div>
                  <div class="lb-stats">
                    <span class="lb-elo">${item.rating.elo}</span>
                    <span class="lb-wl">${item.rating.wins}W / ${item.rating.losses}L</span>
                  </div>
                  <div class="lb-bar-wrap">
                    <div class="lb-bar" style="width:${
                      Math.min(100, Math.round((item.rating.wins / Math.max(1, item.rating.matches)) * 100))
                    }%"></div>
                  </div>
                </div>`).join("")}
            </div>` : `
            <p class="arena-empty-lb">
              No matches recorded yet for <strong>${escapeHtml(this.text.title)}</strong>. Vote above to start ranking its translations!
            </p>`}
        </div>

      </div>`;

    this._attachEvents(containerEl);
  },

  _renderCard(slot, text) {
    const ed = slot === "A" ? this.edA : this.edB;
    const isWinner = this.voted && this.winnerSlot === slot;
    const isLoser = this.voted && this.winnerSlot !== null && this.winnerSlot !== slot;

    // Notice: no edition ID is exposed in DOM attributes prior to voting!
    return `
      <div class="arena-card ${this.voted ? (isWinner ? "winner-card" : "loser-card") : ""}"
           id="arena-card-${slot}" data-slot="${slot}">
        <div class="arena-card-label">
          ${this.voted
            ? `<span class="arena-translator-reveal">${isWinner ? "🏆 " : ""}${escapeHtml(ed.name)}${ed.year ? " (" + escapeHtml(ed.year) + ")" : ""}${isWinner ? " — Winner!" : ""}</span>`
            : `<span class="arena-anon-badge">Translation ${slot}</span>`}
        </div>
        <blockquote class="arena-passage">${formatPoeticLines(text)}</blockquote>
        ${!this.voted
          ? `<button class="btn arena-vote-btn" data-vote-slot="${slot}" id="arena-vote-${slot}">
               👑 Prefer Translation ${slot}
             </button>`
          : `<div class="arena-result-chip ${isWinner ? "chip-win" : "chip-lose"}">
               ${isWinner ? "✓ Your choice" : "✗ Not chosen"}
             </div>`}
      </div>`;
  },

  _renderResult() {
    const winner = this.winnerSlot === "A" ? this.edA : this.edB;
    const loser = this.winnerSlot === "A" ? this.edB : this.edA;
    const wRating = StorageService.getEditionRating(this.text.id, winner.id);
    const lRating = StorageService.getEditionRating(this.text.id, loser.id);
    const sourceId = this.text.sourceEditions.find(e => e.type === "source")?.id || "";
    const edParam = [sourceId, this.edA.id, this.edB.id].filter(Boolean).join(",");

    return `
      <div class="arena-result-banner" style="flex-wrap: wrap;">
        <div class="result-icon">🏆</div>
        <div style="flex: 1; min-width: 200px;">
          <div class="result-winner-name">${escapeHtml(winner.name)} wins this round!</div>
          <div class="result-elo-change">
            New ELO &mdash; ${escapeHtml(winner.name)}: <strong>${wRating.elo}</strong>
            &nbsp;|&nbsp; ${escapeHtml(loser.name)}: <strong>${lRating.elo}</strong>
          </div>
        </div>
        <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
          <a href="#/compare/${encodeURIComponent(this.text.id)}?segment=${encodeURIComponent(this.segment.ref)}&editions=${encodeURIComponent(edParam)}" class="btn btn-secondary btn-sm">
            ⚡ Open in Studio
          </a>
          <button class="btn btn-primary btn-sm" id="arena-continue-btn">⚔️ Next Match</button>
        </div>
      </div>`;
  },

  _buildLeaderboard(ratings) {
    if (!this.text) return [];
    return (this.text.sourceEditions || [])
      .filter(e => e.type === "translation")
      .map(ed => ({ ...ed, rating: ratings[`${this.text.id}:${ed.id}`] || { elo: 1200, wins: 0, losses: 0, matches: 0 } }))
      .filter(ed => ed.rating.matches > 0)
      .sort((a, b) => b.rating.elo - a.rating.elo);
  },

  _attachEvents(containerEl) {
    containerEl.querySelectorAll(".arena-vote-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const slot = btn.dataset.voteSlot;
        const winnerEd = slot === "A" ? this.edA : this.edB;
        const loserEd = slot === "A" ? this.edB : this.edA;
        StorageService.recordArenaResult(this.text.id, winnerEd.id, loserEd.id);
        this.voted = true;
        this.winnerSlot = slot;
        this._paint(containerEl);
      });
    });

    containerEl.querySelector("#arena-next-btn")?.addEventListener("click", () => {
      this.render(containerEl, this.lockedTextId);
    });

    containerEl.querySelector("#arena-continue-btn")?.addEventListener("click", () => {
      this.render(containerEl, this.lockedTextId);
    });

    const sel = containerEl.querySelector("#arena-text-select");
    sel?.addEventListener("change", () => {
      this.render(containerEl, sel.value || "");
    });

    containerEl.querySelector("#arena-reset-btn")?.addEventListener("click", () => {
      if (confirm("Reset all Arena ELO ratings? This cannot be undone.")) {
        StorageService.resetArenaRatings();
        showToast("Arena ratings reset", "info");
        this._paint(containerEl);
      }
    });
  }
};
