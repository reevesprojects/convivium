// Convivium Personal Reading List & Cross-Work Taste Profile View
// Displays the user's chosen editions (Want to Read / Reading / Finished),
// their computed Cross-Work Taste Profile, and personalized edition recommendations across the 86-work corpus.

import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { RecommendationService } from "../services/recommendation.js";
import { ExternalLinksService } from "../services/externalLinks.js";
import { escapeHtml, escapeAttr, showToast } from "../services/utils.js";

export const ReadingListView = {
  render(containerEl) {
    const manifest = CorpusLoader.getManifest();
    const readingList = StorageService.getReadingList();
    const taste = RecommendationService.computeUserTasteProfile(manifest);
    const chosenIds = new Set(readingList.map(r => r.textId));

    // Build personalized recommendations for works the user hasn't picked yet
    const recommendations = [];
    if (taste) {
      const candidateWorks = manifest.filter(t => !chosenIds.has(t.id) && (t.sourceEditions || []).filter(e => e.type === "translation").length >= 3);
      for (const work of candidateWorks.slice(0, 24)) {
        const transEds = work.sourceEditions.filter(e => e.type === "translation");
        const best = transEds
          .map(ed => ({ ed, score: RecommendationService.scoreTasteMatch(ed, taste) }))
          .sort((a, b) => b.score - a.score)[0];
        if (best) {
          recommendations.push({ work, ed: best.ed, score: best.score });
        }
      }
      recommendations.sort((a, b) => b.score - a.score);
    }

    containerEl.innerHTML = `
      <div style="max-width: 1020px; margin: 0 auto;">
        <div class="section-header" style="flex-wrap:wrap; gap:0.75rem;">
          <div>
            <h2 class="section-title">📚 My Reading List &amp; Taste Profile</h2>
            <p style="color:var(--text-secondary); font-size:0.95rem; margin-top:0.25rem;">
              Track the exact translations you've chosen to read and discover matching editions across the library.
            </p>
          </div>
          <div style="display:flex; gap:0.5rem;">
            <a href="#/matchmaker" class="btn btn-primary btn-sm">🎯 Find a Translation</a>
            <a href="#/bookmarks" class="btn btn-secondary btn-sm">⭐ Bookmarks &amp; Notes</a>
          </div>
        </div>

        <!-- Cross-Work Taste Profile Card -->
        ${taste ? `
          <div class="card" style="margin-bottom: 2rem; background: linear-gradient(135deg, var(--accent-surface), var(--bg-surface)); border-color: var(--border-strong);">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
              <h3 style="font-family:var(--font-title); font-size:1.3rem;">✨ Your Translation Taste Profile</h3>
              <span class="pill pill-gold">Based on ${taste.sampleCount} choices &amp; Arena wins</span>
            </div>
            <p style="font-size:1rem; color:var(--text-primary); margin-bottom:1.1rem; font-style:italic;">
              "${escapeHtml(taste.summary)}"
            </p>
            <div class="style-spectrum-grid">
              ${this._renderMeter("Archaic", "Modern Diction", taste.modernity)}
              ${this._renderMeter("Prose", "Rhythmic Verse", taste.poeticity)}
              ${this._renderMeter("Free / Literary", "Close Fidelity", taste.fidelity)}
              ${this._renderMeter("Expansive", "Brisk & Concise", taste.concision)}
            </div>
          </div>
        ` : `
          <div class="card" style="margin-bottom: 2rem; text-align:center; padding:2rem;">
            <h3 style="font-family:var(--font-title); margin-bottom:0.5rem;">Unlock Your Personal Taste Profile</h3>
            <p style="color:var(--text-secondary); max-width:560px; margin:0 auto 1.25rem;">
              Pick a translation on any work or complete one 60-second Matchmaker quiz, and Convivium will learn your style preferences and recommend matching editions across all 86 works.
            </p>
            <a href="#/matchmaker/homer-odyssey" class="btn btn-primary">🎯 Take a 60-Second Matchmaker Quiz</a>
          </div>
        `}

        <!-- Chosen Editions Shelf -->
        <h3 style="font-family:var(--font-title); font-size:1.25rem; margin-bottom:0.85rem;">
          Chosen Editions (${readingList.length})
        </h3>
        ${readingList.length === 0 ? `
          <div class="card" style="text-align:center; padding:2.25rem; margin-bottom:2rem; color:var(--text-muted);">
            No translations picked yet. Click <strong>"☆ Pick to Read"</strong> in Book-Page Preview, Work Overview, or Matchmaker results.
          </div>
        ` : `
          <div class="cards-grid" style="margin-bottom: 2.25rem;">
            ${readingList.map(item => {
              const work = manifest.find(t => t.id === item.textId);
              const ed = work?.sourceEditions?.find(e => e.id === item.editionId) || { id: item.editionId, name: item.editionName, year: item.year, isbn: item.isbn };
              const acquireLinks = ExternalLinksService.getAcquireEditionLinks(ed, work || { title: item.textTitle }).slice(0, 3);

              return `
                <article class="card">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">${escapeHtml(item.textTitle)}</h3>
                      <div class="card-subtitle">✒️ ${escapeHtml(item.editionName)}</div>
                    </div>
                    <select class="arena-select reading-status-select" data-text-id="${escapeAttr(item.textId)}" aria-label="Reading status" style="max-width:130px; font-size:0.78rem;">
                      <option value="want" ${item.status === "want" ? "selected" : ""}>📌 Want to Read</option>
                      <option value="reading" ${item.status === "reading" ? "selected" : ""}>📖 Reading</option>
                      <option value="finished" ${item.status === "finished" ? "selected" : ""}>✅ Finished</option>
                    </select>
                  </div>

                  ${item.isbn ? `<div style="font-family:var(--font-mono); font-size:0.75rem; color:var(--text-muted); margin-bottom:0.75rem;">ISBN: ${escapeHtml(item.isbn)}</div>` : ""}

                  <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:1rem;">
                    ${acquireLinks.map(l => `
                      <a href="${l.url}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" style="border:1px solid var(--border-subtle); font-size:0.74rem;">
                        ${l.icon} ${escapeHtml(l.label)} ↗
                      </a>
                    `).join("")}
                  </div>

                  <div class="card-footer">
                    <a href="#/compare/${encodeURIComponent(item.textId)}?mode=book&editions=${encodeURIComponent(item.editionId)}" class="btn btn-primary btn-sm">
                      📖 Preview Edition
                    </a>
                    <button type="button" class="btn btn-ghost btn-sm btn-remove-reading" data-text-id="${escapeAttr(item.textId)}" style="color:var(--accent-danger);">
                      ✕ Remove
                    </button>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        `}

        <!-- Cross-Work Personalized Recommendations -->
        ${recommendations.length > 0 ? `
          <h3 style="font-family:var(--font-title); font-size:1.25rem; margin-bottom:0.85rem;">
            ✨ Recommended Editions for Your Taste
          </h3>
          <div class="cards-grid">
            ${recommendations.slice(0, 6).map(({ work, ed, score }) => `
              <article class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">${escapeHtml(work.title)}</h3>
                    <div class="card-subtitle">${escapeHtml(work.originalTitle)}</div>
                  </div>
                  <span class="pill pill-notes">${score}% Match</span>
                </div>
                <div style="margin-bottom:0.85rem;">
                  <div style="font-size:0.75rem; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Suggested Translator</div>
                  <strong style="font-size:1.02rem; color:var(--accent-primary);">✒️ ${escapeHtml(ed.name)}</strong>
                  <div style="font-size:0.82rem; color:var(--text-secondary); margin-top:0.2rem;">${escapeHtml(ed.highlights || ed.format || "")}</div>
                </div>
                <div class="card-footer">
                  <a href="#/compare/${encodeURIComponent(work.id)}?mode=book&editions=${encodeURIComponent(ed.id)}" class="btn btn-secondary btn-sm">📖 Preview</a>
                  <a href="#/texts/${encodeURIComponent(work.id)}" class="btn btn-ghost btn-sm">Buyer's Guide &raquo;</a>
                </div>
              </article>
            `).join("")}
          </div>
        ` : ""}
      </div>
    `;

    containerEl.querySelectorAll(".reading-status-select").forEach(sel => {
      sel.addEventListener("change", () => {
        StorageService.updateReadingStatus(sel.dataset.textId, sel.value);
        showToast("Updated reading status", "info");
      });
    });

    containerEl.querySelectorAll(".btn-remove-reading").forEach(btn => {
      btn.addEventListener("click", () => {
        StorageService.removeFromReadingList(btn.dataset.textId);
        showToast("Removed from Reading List", "info");
        this.render(containerEl);
      });
    });
  },

  _renderMeter(leftLabel, rightLabel, value) {
    return `
      <div class="spectrum-meter">
        <div class="spectrum-labels">
          <span>${leftLabel}</span>
          <strong>${value}%</strong>
          <span>${rightLabel}</span>
        </div>
        <div class="spectrum-track">
          <div class="spectrum-fill" style="width:${value}%;"></div>
        </div>
      </div>
    `;
  }
};
