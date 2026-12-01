// Convivium Detail Views (Text Overview with Buyer's Guide & Famous Cruxes, Author Detail, Translator Detail)

import { AUTHORS } from "../data/authors.js";
import { TRANSLATORS } from "../data/translators.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import { ExternalLinksService } from "../services/externalLinks.js";
import { RecommendationService } from "../services/recommendation.js";
import { AudioService } from "../services/audio.js";
import { ShareCardModal } from "./shareCardModal.js";
import { escapeHtml, escapeAttr, formatPoeticLines, getLanguageMeta, cleanTranslatorName, showToast } from "../services/utils.js";

export const DetailView = {
  async renderTextDetail(containerEl, textId) {
    AudioService.stop();
    const manifestEntry = CorpusLoader.getManifestEntry(textId);
    if (!manifestEntry) {
      containerEl.innerHTML = `<div style="padding: 3rem; text-align: center;"><h3>Text Not Found</h3><a href="#/catalog" class="btn btn-secondary">Return to Catalog</a></div>`;
      return;
    }

    // Load full work so Buyer's Guide pacing stats and Famous Cruxes are live
    const text = (await CorpusLoader.loadTextById(textId)) || manifestEntry;
    const author = AUTHORS.find(a => a.id === text.authorId);
    const authorName = author ? author.name : text.authorId;
    const externalLinks = ExternalLinksService.getTextLinks(text);
    const langMeta = getLanguageMeta(text.language);
    const badgesMap = RecommendationService.computeBestForBadges(text);
    const tasteProfile = RecommendationService.computeUserTasteProfile(CorpusLoader.getManifest());
    const chosen = StorageService.getChosenEdition(text.id);
    const cruxes = RecommendationService.getCruxesForText(text);
    const transEds = (text.sourceEditions || []).filter(e => e.type === "translation");

    containerEl.innerHTML = `
      <div style="max-width: 1040px; margin: 0 auto;">
        <div style="margin-bottom: 1.25rem;">
          <a href="#/catalog" class="btn btn-ghost btn-sm">&larr; Back to Library</a>
        </div>

        <div class="card" style="margin-bottom: 2rem;">
          <div class="card-header" style="border-bottom: 1px solid var(--border-subtle); padding-bottom: 1rem; margin-bottom: 1rem;">
            <div>
              <h1 class="card-title" style="font-size: 2rem;">${escapeHtml(text.title)}</h1>
              <div class="card-subtitle" style="font-size: 1.2rem;">
                <cite>${escapeHtml(text.originalTitle)}</cite> — by <a href="#/authors/${encodeURIComponent(text.authorId)}" style="color: var(--accent-primary); text-decoration: underline;">${escapeHtml(authorName)}</a>
              </div>
            </div>
            <span class="pill ${langMeta.pillClass}" style="font-size: 0.9rem;">
              ${escapeHtml(text.language)}
            </span>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; background-color: var(--bg-secondary); padding: 1rem; border-radius: var(--radius-md);">
            <div><span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: block;">Date</span><strong>${escapeHtml(text.date)}</strong></div>
            <div><span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: block;">Format / Meter</span><strong>${escapeHtml(text.format || "Verse")}</strong></div>
            <div><span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: block;">Genre</span><strong>${escapeHtml(text.genre || "Literature")}</strong></div>
            <div><span style="font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: block;">Translations</span><strong>${transEds.length} Editions</strong></div>
          </div>

          <p style="font-size: 1.05rem; line-height: 1.6; margin-bottom: 1.5rem; color: var(--text-secondary);">
            ${escapeHtml(text.description)}
          </p>

          <!-- Reader Decision & Studio Action Bar -->
          <div style="display: flex; gap: 0.65rem; margin-bottom: 2rem; flex-wrap: wrap;">
            ${transEds.length >= 3 ? `
              <a href="#/matchmaker/${encodeURIComponent(text.id)}" class="btn btn-primary" style="flex: 1 1 210px;">
                <span>🎯 Find My Translation (60s Quiz)</span>
              </a>
            ` : ""}
            <a href="#/compare/${encodeURIComponent(text.id)}?mode=book" class="btn ${transEds.length < 3 ? "btn-primary" : "btn-secondary"}" style="flex: 1 1 190px;">
              <span>📖 Book-Page Preview</span>
            </a>
            <a href="#/compare/${encodeURIComponent(text.id)}" class="btn btn-secondary" style="flex: 1 1 180px;">
              <span>⚡ Parallel Studio</span>
            </a>
            <a href="#/compare/${encodeURIComponent(text.id)}?mode=interlinear" class="btn btn-secondary">
              <span>☰ Interlinear</span>
            </a>
            <a href="#/import?for=${encodeURIComponent(text.id)}" class="btn btn-ghost" style="border:1px solid var(--border-subtle);">
              <span>✍️ Add Column</span>
            </a>
          </div>

          <!-- 🔍 Famous Cruxes Showcase -->
          ${cruxes.length > 0 ? `
            <div class="crux-showcase-box" style="margin-bottom: 2rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
                <h3 style="font-family:var(--font-title); font-size:1.25rem; margin:0;">🔍 Famous Cruxes — How Translators Handle Key Lines</h3>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-crux-share-card">🃏 Share Comparison Card</button>
              </div>
              ${cruxes.length > 1 ? `
                <div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-bottom:0.85rem;">
                  ${cruxes.map((c, idx) => `
                    <button type="button" class="filter-chip ${idx === 0 ? "active" : ""} btn-crux-tab" data-crux-idx="${idx}">${escapeHtml(c.title)}</button>
                  `).join("")}
                </div>
              ` : ""}
              <div id="crux-showcase-content"></div>
            </div>
          ` : ""}

          <!-- Edition Buyer's Guide & Style Spectrum -->
          <div style="margin-bottom: 2rem;">
            <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.85rem;">
              <h3 style="font-family: var(--font-title); margin: 0;">📊 Edition Buyer's Guide &amp; Style Spectrum</h3>
              <span style="font-size:0.8rem; color:var(--text-muted);">Compare modernity, concision, rhythm, and availability</span>
            </div>

            <div style="display: flex; flex-direction: column; gap: 0.75rem;">
              ${transEds.map(ed => {
                const profile = RecommendationService.profileEdition(ed, text);
                const badges = badgesMap.get(ed.id) || [];
                const tasteMatch = RecommendationService.scoreTasteMatch(ed, tasteProfile, text);
                const isChosen = chosen && chosen.editionId === ed.id;
                const acquireLinks = ExternalLinksService.getAcquireEditionLinks(ed, text).slice(0, 3);
                const audioInfo = AudioService.getAudiobookInfo(text.id, ed);

                return `
                  <div class="buyers-guide-row ${isChosen ? "buyers-guide-chosen" : ""}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:0.6rem; margin-bottom:0.55rem;">
                      <div>
                        <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                          <strong style="font-size:1.05rem;">✒️ ${escapeHtml(ed.name)}</strong>
                          <span class="pill pill-gold">${escapeHtml(ed.year || "")}</span>
                          <span class="pill pill-verse">${escapeHtml(ed.format || "Verse")}</span>
                          ${profile.isPublicDomain ? `<span class="pill pill-commentary">Free Public Domain</span>` : ""}
                          ${badges.map(b => `<span class="pill pill-sample" title="${escapeAttr(b.reason)}">${b.icon} ${escapeHtml(b.badge)}</span>`).join("")}
                          ${tasteMatch !== null ? `<span class="pill pill-notes">✨ ${tasteMatch}% Taste Match</span>` : ""}
                        </div>
                        ${ed.highlights ? `<div style="font-size:0.85rem; color:var(--text-secondary); margin-top:0.25rem;">${escapeHtml(ed.highlights)}</div>` : ""}
                        ${audioInfo ? `<div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.2rem;">🎧 Notable Audio: <strong>${escapeHtml(audioInfo.narrator)}</strong> (${escapeHtml(audioInfo.platform)})</div>` : ""}
                      </div>
                      <button type="button" class="btn ${isChosen ? "btn-primary" : "btn-secondary"} btn-sm btn-detail-pick" data-ed-id="${escapeAttr(ed.id)}">
                        ${isChosen ? "✓ My Chosen Edition" : "☆ Pick to Read"}
                      </button>
                    </div>

                    <!-- 4-Axis Style Spectrum Mini-Bars -->
                    <div class="buyers-spectrum-row">
                      <div><span>Modernity</span><div class="mini-bar"><div style="width:${profile.modernity}%"></div></div><strong>${profile.modernity}</strong></div>
                      <div><span>Rhythm</span><div class="mini-bar"><div style="width:${profile.poeticity}%"></div></div><strong>${profile.poeticity}</strong></div>
                      <div><span>Fidelity</span><div class="mini-bar"><div style="width:${profile.fidelity}%"></div></div><strong>${profile.fidelity}</strong></div>
                      <div><span>Concision</span><div class="mini-bar"><div style="width:${profile.concision}%"></div></div><strong>${profile.concision}</strong></div>
                    </div>

                    <!-- Direct Get This Edition Links -->
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.45rem; margin-top:0.6rem; padding-top:0.5rem; border-top:1px dashed var(--border-subtle);">
                      <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                        ${acquireLinks.map(l => `
                          <a href="${l.url}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" style="border:1px solid var(--border-subtle); font-size:0.75rem; padding:0.2rem 0.55rem;">
                            ${l.icon} ${escapeHtml(l.label)} ↗
                          </a>
                        `).join("")}
                      </div>
                      <a href="#/compare/${encodeURIComponent(text.id)}?mode=book&editions=${encodeURIComponent(ed.id)}" class="btn btn-ghost btn-sm" style="font-size:0.76rem; color:var(--accent-primary);">
                        📖 Preview Page Feel &raquo;
                      </a>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>

          <!-- External Repositories -->
          ${externalLinks.length > 0 ? `
            <div style="background: linear-gradient(to bottom right, var(--bg-secondary), var(--bg-surface)); border: 1px solid var(--border-strong); border-radius: var(--radius-md); padding: 1.25rem;">
              <h3 style="font-family: var(--font-title); font-size: 1.15rem; margin: 0 0 0.75rem; color: var(--text-primary);">
                🌐 Complete Work &amp; Digital Archives
              </h3>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.75rem;">
                ${externalLinks.map(link => `
                  <a href="${link.url}" target="_blank" rel="noopener noreferrer" class="card" style="padding: 0.8rem 1rem; text-decoration: none; background-color: var(--bg-surface);">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                      <span>${link.icon}</span>
                      <strong style="color: var(--text-primary); font-size: 0.9rem;">${escapeHtml(link.name)}</strong>
                    </div>
                    <div style="font-size: 0.74rem; color: var(--accent-primary); font-weight: 700;">${escapeHtml(link.category)} ↗</div>
                  </a>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    // Render active Famous Crux spotlight
    let activeCruxIdx = 0;
    const renderCrux = (idx) => {
      activeCruxIdx = idx;
      const c = cruxes[idx];
      const box = containerEl.querySelector("#crux-showcase-content");
      if (!box || !c) return;
      const seg = c.segment;
      box.innerHTML = `
        <div style="background:var(--accent-surface); border-left:3px solid var(--accent-primary); padding:0.75rem 1rem; border-radius:0 var(--radius-sm) var(--radius-sm) 0; margin-bottom:0.85rem;">
          <div style="font-family:var(--font-serif-cormorant); font-size:1.15rem; font-weight:700; margin-bottom:0.25rem;" lang="${langMeta.bcp47}" dir="${langMeta.dir}">
            ${formatPoeticLines(c.greekOrSource || seg.source)}
          </div>
          <div style="font-size:0.86rem; color:var(--text-secondary); line-height:1.5;">${escapeHtml(c.explainer)}</div>
        </div>
        <div class="crux-translations-grid">
          ${transEds.slice(0, 6).map(ed => `
            <div class="crux-trans-card">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.25rem;">
                <span style="font-size:0.75rem; font-weight:700; color:var(--text-muted);">${escapeHtml(ed.name)}</span>
                ${AudioService.isSupported() ? `
                  <button type="button" class="btn-icon btn-crux-listen" data-ed-id="${escapeAttr(ed.id)}" title="Listen aloud" style="width:24px; height:24px; font-size:0.8rem;">🔊</button>
                ` : ""}
              </div>
              <div style="font-family:var(--user-font-family); font-size:1.05rem; line-height:1.5;">
                ${formatPoeticLines(seg.translations?.[ed.id] || "")}
              </div>
            </div>
          `).join("")}
        </div>
      `;

      box.querySelectorAll(".btn-crux-listen").forEach(btn => {
        btn.addEventListener("click", () => {
          const edId = btn.dataset.edId;
          const resetIcons = () => box.querySelectorAll(".btn-crux-listen").forEach(b => { b.textContent = "🔊"; });
          AudioService.toggleSpeak(`crux:${idx}:${edId}`, seg.translations?.[edId] || "", {
            onStart: () => { resetIcons(); btn.textContent = "⏹"; },
            onEnd: resetIcons
          });
        });
      });
    };

    if (cruxes.length > 0) {
      renderCrux(0);
      containerEl.querySelectorAll(".btn-crux-tab").forEach(tab => {
        tab.addEventListener("click", () => {
          containerEl.querySelectorAll(".btn-crux-tab").forEach(t => t.classList.remove("active"));
          tab.classList.add("active");
          renderCrux(parseInt(tab.dataset.cruxIdx, 10));
        });
      });

      containerEl.querySelector("#btn-crux-share-card")?.addEventListener("click", () => {
        const c = cruxes[activeCruxIdx] || cruxes[0];
        ShareCardModal.open(text, c.segment, transEds.slice(0, 3).map(e => e.id));
      });
    }

    // Pick Edition buttons
    containerEl.querySelectorAll(".btn-detail-pick").forEach(btn => {
      btn.addEventListener("click", () => {
        const ed = transEds.find(e => e.id === btn.dataset.edId);
        if (!ed) return;
        StorageService.setChosenEdition({
          textId: text.id,
          textTitle: text.title,
          editionId: ed.id,
          editionName: ed.name,
          year: ed.year || "",
          isbn: ed.isbn || ""
        });
        showToast(`Saved "${ed.name}" to your Reading List!`, "success");
        this.renderTextDetail(containerEl, textId);
      });
    });
  },

  renderAuthorDetail(containerEl, authorId) {
    const author = AUTHORS.find(a => a.id === authorId);
    if (!author) {
      containerEl.innerHTML = `<div style="padding: 3rem; text-align: center;"><h3>Author Not Found</h3><a href="#/authors" class="btn btn-secondary">Back to Authors</a></div>`;
      return;
    }

    const authorTexts = CorpusLoader.getManifest().filter(t => t.authorId === author.id);
    const authorLinks = ExternalLinksService.getAuthorLinks(author);
    const langMeta = getLanguageMeta(author.language);

    containerEl.innerHTML = `
      <div style="max-width: 900px; margin: 0 auto;">
        <div style="margin-bottom: 1.5rem;">
          <a href="#/authors" class="btn btn-ghost btn-sm">&larr; Back to Authors</a>
        </div>

        <div class="card" style="margin-bottom: 2rem;">
          <div class="card-header">
            <div>
              <h1 class="card-title" style="font-size: 2.2rem;">${author.image} ${escapeHtml(author.name)}</h1>
              <div class="card-subtitle" style="font-size: 1.3rem;"><cite>${escapeHtml(author.originalName)}</cite> • ${escapeHtml(author.era)}</div>
            </div>
            <span class="pill ${langMeta.pillClass}" style="font-size: 0.9rem;">${escapeHtml(author.language)}</span>
          </div>

          <div class="card-meta" style="margin-bottom: 1.5rem;">
            <span class="pill pill-gold">${escapeHtml(author.period)}</span>
            ${author.genres.map(g => `<span class="pill pill-verse">${escapeHtml(g)}</span>`).join("")}
          </div>

          <p style="font-size: 1.05rem; line-height: 1.7; color: var(--text-secondary); margin-bottom: 2rem;">
            ${escapeHtml(author.bio)}
          </p>

          <h3 style="font-family: var(--font-title); margin-bottom: 1rem;">Works by ${escapeHtml(author.name)} in Library (${authorTexts.length})</h3>
          ${authorTexts.length > 0 ? `
            <div style="display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 2rem;">
              ${authorTexts.map(t => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; background-color: var(--bg-secondary); border-radius: var(--radius-md); flex-wrap: wrap; gap: 0.5rem;">
                  <div>
                    <h4 style="font-family: var(--font-title); font-size: 1.15rem;">${escapeHtml(t.title)} (${escapeHtml(t.originalTitle)})</h4>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(t.format)} • ${escapeHtml(t.date)}</div>
                  </div>
                  <div style="display: flex; gap: 0.45rem; flex-wrap:wrap;">
                    <a href="#/matchmaker/${encodeURIComponent(t.id)}" class="btn btn-secondary btn-sm">🎯 Matchmaker</a>
                    <a href="#/texts/${encodeURIComponent(t.id)}" class="btn btn-secondary btn-sm">Buyer's Guide</a>
                    <a href="#/compare/${encodeURIComponent(t.id)}" class="btn btn-primary btn-sm">Compare &raquo;</a>
                  </div>
                </div>
              `).join("")}
            </div>
          ` : `
            <div style="padding: 1.25rem; background: var(--bg-secondary); border-radius: var(--radius-md); color: var(--text-muted); margin-bottom: 2rem;">
              No aligned passages for ${escapeHtml(author.name)} yet. <a href="#/import" style="color: var(--accent-primary); text-decoration: underline;">Import a passage</a> or explore external archives below.
            </div>
          `}

          ${authorLinks.length > 0 ? `
            <div style="background-color: var(--bg-secondary); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1.25rem;">
              <h3 style="font-family: var(--font-title); font-size: 1.15rem; margin-bottom: 0.75rem;">🌐 Find Complete Works by ${escapeHtml(author.name)} Online</h3>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0.75rem;">
                ${authorLinks.map(link => `
                  <a href="${link.url}" target="_blank" rel="noopener noreferrer" class="card" style="padding: 0.75rem 1rem; text-decoration: none; background-color: var(--bg-surface);">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                      <span>${link.icon}</span>
                      <strong style="color: var(--text-primary); font-size: 0.9rem;">${escapeHtml(link.name)}</strong>
                    </div>
                    <div style="font-size: 0.75rem; color: var(--accent-primary); font-weight: 600;">${escapeHtml(link.category)} ↗</div>
                  </a>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;
  },

  renderTranslatorDetail(containerEl, translatorId) {
    const translator = TRANSLATORS.find(t => t.id === translatorId);
    if (!translator) {
      containerEl.innerHTML = `<div style="padding: 3rem; text-align: center;"><h3>Translator Not Found</h3><a href="#/translators" class="btn btn-secondary">Back to Translators</a></div>`;
      return;
    }

    const translatorLinks = ExternalLinksService.getTranslatorLinks(translator);
    const manifest = CorpusLoader.getManifest();

    const corpusTexts = manifest.filter(t =>
      t.sourceEditions && t.sourceEditions.some(ed => {
        if (ed.type !== "translation") return false;
        if (translator.editions && translator.editions.some(e => e.textId === t.id)) return true;
        const cleanEdName = cleanTranslatorName(ed.name).toLowerCase();
        const transName = translator.name.toLowerCase();
        const lastName = transName.split(" ").pop();
        return cleanEdName.includes(transName) || (lastName.length > 3 && cleanEdName.includes(lastName));
      })
    );

    containerEl.innerHTML = `
      <div style="max-width: 900px; margin: 0 auto;">
        <div style="margin-bottom: 1.5rem;">
          <a href="#/translators" class="btn btn-ghost btn-sm">&larr; Back to Translators</a>
        </div>

        <div class="card" style="margin-bottom: 2rem;">
          <div class="card-header">
            <div>
              <h1 class="card-title" style="font-size: 2.2rem;">✒️ ${escapeHtml(translator.name)}</h1>
              <div class="card-subtitle" style="font-size: 1.15rem;">${escapeHtml(translator.dates)} • ${escapeHtml(translator.nationality)}</div>
            </div>
            <span class="pill pill-gold">${escapeHtml(translator.century)}</span>
          </div>

          <div style="background-color: var(--accent-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1.25rem; margin-bottom: 1.5rem;">
            <div style="font-size: 0.8rem; font-weight: 700; text-transform: uppercase; color: var(--accent-primary); margin-bottom: 0.25rem;">
              Translation Philosophy &amp; Style
            </div>
            <p style="font-size: 1.05rem; font-style: italic; color: var(--text-primary); line-height: 1.5;">
              "${escapeHtml(translator.approach)}"
            </p>
          </div>

          <p style="font-size: 1.05rem; line-height: 1.7; color: var(--text-secondary); margin-bottom: 2rem;">
            ${escapeHtml(translator.bio)}
          </p>

          ${corpusTexts.length > 0 ? `
            <h3 style="font-family: var(--font-title); margin-bottom: 0.75rem;">Texts Available in Convivium (${corpusTexts.length})</h3>
            <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 2rem;">
              ${corpusTexts.map(t => {
                const ed = t.sourceEditions.find(e => {
                  if (e.type !== "translation") return false;
                  if (translator.editions && translator.editions.some(edMatch => edMatch.textId === t.id && edMatch.rawName === e.name)) return true;
                  return cleanTranslatorName(e.name).toLowerCase().includes(translator.name.toLowerCase());
                });
                return `
                  <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 1rem; background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); flex-wrap: wrap; gap: 0.5rem;">
                    <div>
                      <strong style="font-family: var(--font-title);">${escapeHtml(t.title)}</strong>
                      <div style="font-size: 0.82rem; color: var(--text-muted);">${escapeHtml(ed ? ed.name : "")} &mdash; ${escapeHtml(t.passageRef || "")}</div>
                    </div>
                    <div style="display:flex; gap:0.4rem;">
                      <a href="#/compare/${encodeURIComponent(t.id)}?mode=book${ed ? `&editions=${encodeURIComponent(ed.id)}` : ""}" class="btn btn-secondary btn-sm">📖 Preview</a>
                      <a href="#/compare/${encodeURIComponent(t.id)}" class="btn btn-primary btn-sm">Compare &raquo;</a>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : ""}

          ${translatorLinks.length > 0 ? `
            <div style="background-color: var(--bg-secondary); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1.25rem;">
              <h3 style="font-family: var(--font-title); font-size: 1.15rem; margin-bottom: 0.75rem;">🌐 Find Translations by ${escapeHtml(translator.name)} Online</h3>
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0.75rem;">
                ${translatorLinks.map(link => `
                  <a href="${link.url}" target="_blank" rel="noopener noreferrer" class="card" style="padding: 0.75rem 1rem; text-decoration: none; background-color: var(--bg-surface);">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                      <span>${link.icon}</span>
                      <strong style="color: var(--text-primary); font-size: 0.9rem;">${escapeHtml(link.name)}</strong>
                    </div>
                    <div style="font-size: 0.75rem; color: var(--accent-primary); font-weight: 600;">${escapeHtml(link.category)} ↗</div>
                  </a>
                `).join("")}
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;
  }
};
