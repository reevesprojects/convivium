// Convivium Catalog & Directory Component
// Powered by lightweight CATALOG_MANIFEST: instant render, curated collections, accurate century date parsing,
// full language coverage, route-synced tabs, and paginated/filterable Translators directory.

import { AUTHORS } from "../data/authors.js";
import { TRANSLATORS } from "../data/translators.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { StorageService } from "../services/storage.js";
import {
  escapeHtml,
  escapeAttr,
  parseYear,
  formatYearRangeLabel,
  getLanguageMeta,
  showToast
} from "../services/utils.js";

const COLLECTIONS = [
  { id: "all", label: "All Works", icon: "🌐", match: () => true },
  {
    id: "epic",
    label: "Epic Poetry",
    icon: "⚔️",
    match: t => /epic/i.test(`${t.genre} ${t.format} ${t.description}`)
  },
  {
    id: "drama",
    label: "Tragedy & Drama",
    icon: "🎭",
    match: t => /tragedy|drama|comedy|play/i.test(`${t.genre} ${t.format}`)
  },
  {
    id: "philosophy",
    label: "Philosophy & Stoicism",
    icon: "🦉",
    match: t => /philosophy|stoic|dialogue|treatise|rhetoric|ethics|politics/i.test(`${t.genre} ${t.description}`)
  },
  {
    id: "sacred",
    label: "Sacred & Near Eastern",
    icon: "📜",
    match: t => t.shard === "nearEastern" || /sacred|scripture|gospel|genesis|gita|tao/i.test(`${t.genre} ${t.title}`)
  },
  {
    id: "medieval",
    label: "Medieval & Renaissance",
    icon: "👑",
    match: t => t.shard === "medievalRenaissance"
  },
  {
    id: "modern",
    label: "Modern Classics",
    icon: "🖋️",
    match: t => t.shard === "modern"
  }
];

const TRANSLATORS_PER_PAGE = 48;

export const CatalogView = {
  activeTab: "texts",
  activeCollection: "all",
  filterLanguage: "all",
  filterFormat: "all",
  minYearFilter: -2100,
  maxYearFilter: 2000,
  searchQuery: "",
  showEmptyAuthors: false,
  translatorCentury: "all",
  translatorSort: "curated",
  translatorPage: 1,

  render(containerEl) {
    const allTexts = CorpusLoader.getManifest();
    const activeAuthorsCount = AUTHORS.filter(a => allTexts.some(t => t.authorId === a.id)).length;

    const totalSpan = 2000 - (-2100);
    const leftPercent = Math.max(0, Math.min(100, ((this.minYearFilter - (-2100)) / totalSpan) * 100));
    const rightPercent = Math.max(0, Math.min(100, 100 - (((this.maxYearFilter - (-2100)) / totalSpan) * 100)));

    const last = StorageService.getLastVisited();
    const lastText = last ? allTexts.find(t => t.id === last.textId) : null;

    containerEl.innerHTML = `
      <div class="hero-section">
        <span class="hero-eyebrow">Digital Humanities Comparative Studio • ${allTexts.length} Landmark Works</span>
        <h1 class="hero-title">Convivium</h1>
        <p class="hero-subtitle">
          Compare classical Greek, Latin, Hebrew, Sanskrit, Chinese, Persian, and European masterpieces across centuries of historical and modern translations. Discover linguistic nuances, poetic variances, and interpretive choices side-by-side.
        </p>
        <div class="hero-actions">
          ${last && lastText ? `
            <a href="#/compare/${encodeURIComponent(last.textId)}?segment=${encodeURIComponent(last.segmentRef)}" class="btn btn-primary">
              <span>▶</span> Continue: ${escapeHtml(lastText.title)}
            </a>
          ` : `
            <a href="#/compare/homer-odyssey" class="btn btn-primary">
              <span>⚡</span> Explore Homer's Odyssey
            </a>
          `}
          <a href="#/matchmaker" class="btn btn-secondary">
            <span>🎯</span> Find My Translation (60s Quiz)
          </a>
          <a href="#/arena" class="btn btn-secondary">
            <span>⚔️</span> Translation Arena
          </a>
          <button class="btn btn-secondary" id="btn-open-importer">
            <span>➕</span> Import Text / Column
          </button>
        </div>
      </div>

      <!-- Main Navigation Tabs -->
      <div class="filter-bar">
        <div class="toggle-group" style="margin-right: auto;">
          <button class="toggle-btn ${this.activeTab === "texts" ? "active" : ""}" data-tab="texts">
            📚 Texts (${allTexts.length})
          </button>
          <button class="toggle-btn ${this.activeTab === "authors" ? "active" : ""}" data-tab="authors">
            🏛️ Authors (${activeAuthorsCount})
          </button>
          <button class="toggle-btn ${this.activeTab === "translators" ? "active" : ""}" data-tab="translators">
            ✒️ Translators (${TRANSLATORS.length})
          </button>
        </div>

        <input 
          type="search" 
          class="filter-search-input" 
          placeholder="Filter ${this.activeTab} by keyword..." 
          id="catalog-filter-input"
          value="${escapeAttr(this.searchQuery)}"
        />
      </div>

      <!-- Curated Collections Bar (Texts tab) -->
      ${this.activeTab === "texts" ? `
        <div class="collections-bar" role="group" aria-label="Curated Collections">
          ${COLLECTIONS.map(col => `
            <button class="collection-pill ${this.activeCollection === col.id ? "active" : ""}" data-collection="${col.id}">
              <span>${col.icon}</span>
              <span>${col.label}</span>
            </button>
          `).join("")}
        </div>

        <div style="background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 1.1rem 1.25rem; margin-bottom: 1.5rem; display: flex; flex-wrap: wrap; gap: 1.5rem; align-items: center; justify-content: space-between;">
          <div style="flex: 1 1 340px; min-width: 260px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
              <span style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; display: flex; align-items: center; gap: 0.35rem;">
                <span>⏳</span> Composition Date Range:
              </span>
              <strong id="year-slider-label" style="font-family: var(--font-mono, monospace); color: var(--accent-primary); font-size: 0.9rem;">
                ${formatYearRangeLabel(this.minYearFilter, this.maxYearFilter)}
              </strong>
            </div>

            <div class="dual-slider-container">
              <div class="dual-slider-track"></div>
              <div class="dual-slider-range" id="dual-slider-range-bar" style="left: ${leftPercent}%; right: ${rightPercent}%;"></div>
              <input type="range" class="dual-slider-input" id="catalog-year-min-slider" min="-2100" max="2000" step="25" value="${this.minYearFilter}" aria-label="Starting Year" />
              <input type="range" class="dual-slider-input" id="catalog-year-max-slider" min="-2100" max="2000" step="25" value="${this.maxYearFilter}" aria-label="Ending Year" />
            </div>

            <div style="display: flex; justify-content: space-between; font-size: 0.72rem; color: var(--text-muted); margin-top: 0.25rem; font-family: var(--font-mono);">
              <span>2100 BCE</span>
              <span>1000 BCE</span>
              <span>1 CE</span>
              <span>1000 CE</span>
              <span>2000 CE</span>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
            <label for="catalog-language-select" style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">
              🌐 Language:
            </label>
            <select 
              id="catalog-language-select" 
              style="padding: 0.45rem 0.9rem; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background-color: var(--bg-secondary); color: var(--text-primary); font-family: var(--font-sans); font-size: 0.88rem; cursor: pointer; min-width: 210px;"
            >
              <option value="all" ${this.filterLanguage === "all" ? "selected" : ""}>All Languages</option>
              <option value="Greek" ${this.filterLanguage === "Greek" ? "selected" : ""}>Ancient &amp; Koine Greek (🏛️)</option>
              <option value="Latin" ${this.filterLanguage === "Latin" ? "selected" : ""}>Classical &amp; Medieval Latin (🦅)</option>
              <option value="Hebrew" ${this.filterLanguage === "Hebrew" ? "selected" : ""}>Biblical Hebrew (📜)</option>
              <option value="Sanskrit" ${this.filterLanguage === "Sanskrit" ? "selected" : ""}>Sanskrit (🪷)</option>
              <option value="Akkadian" ${this.filterLanguage === "Akkadian" ? "selected" : ""}>Akkadian (🏺)</option>
              <option value="Chinese" ${this.filterLanguage === "Chinese" ? "selected" : ""}>Classical Chinese (☯️)</option>
              <option value="Persian" ${this.filterLanguage === "Persian" ? "selected" : ""}>Classical Persian (🍷)</option>
              <option value="English_All" ${this.filterLanguage === "English_All" ? "selected" : ""}>Old, Middle &amp; Early Modern English (🛡️)</option>
              <option value="French_All" ${this.filterLanguage === "French_All" ? "selected" : ""}>French (Old, Classical &amp; Modern 🥀)</option>
              <option value="Italian" ${this.filterLanguage === "Italian" ? "selected" : ""}>Italian (Dante / Petrarch / Boccaccio)</option>
              <option value="Spanish" ${this.filterLanguage === "Spanish" ? "selected" : ""}>Spanish (Cervantes)</option>
              <option value="Portuguese" ${this.filterLanguage === "Portuguese" ? "selected" : ""}>Portuguese (Camões)</option>
              <option value="German" ${this.filterLanguage === "German" ? "selected" : ""}>German (Goethe / Faust 🖋️)</option>
              <option value="Russian" ${this.filterLanguage === "Russian" ? "selected" : ""}>Russian (Pushkin / Dostoevsky 🪶)</option>
              <option value="Norwegian" ${this.filterLanguage === "Norwegian" ? "selected" : ""}>Norwegian (Ibsen ❄️)</option>
            </select>
          </div>

          <div style="display: flex; gap: 0.35rem; align-items: center;">
            <span style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700; margin-right: 0.2rem;">Format:</span>
            <button class="filter-chip ${this.filterFormat === "all" ? "active" : ""}" data-fmt="all">All</button>
            <button class="filter-chip ${this.filterFormat === "Verse" ? "active" : ""}" data-fmt="Verse">Verse</button>
            <button class="filter-chip ${this.filterFormat === "Prose" ? "active" : ""}" data-fmt="Prose">Prose</button>
          </div>
        </div>
      ` : ""}

      <!-- Secondary Filters for Authors Tab -->
      ${this.activeTab === "authors" ? `
        <div class="filter-bar" style="justify-content: space-between;">
          <span style="font-size: 0.85rem; color: var(--text-secondary);">
            Showing authors with texts currently in Convivium.
          </span>
          <label style="display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.82rem; color: var(--text-secondary); cursor: pointer;">
            <input type="checkbox" id="toggle-empty-authors" ${this.showEmptyAuthors ? "checked" : ""} />
            Include ${AUTHORS.length - activeAuthorsCount} planned authors without texts yet
          </label>
        </div>
      ` : ""}

      <!-- Secondary Filters for Translators Tab -->
      ${this.activeTab === "translators" ? `
        <div class="filter-bar" style="justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;">
            <label for="translator-century-select" style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Era:</label>
            <select id="translator-century-select" class="arena-select">
              <option value="all" ${this.translatorCentury === "all" ? "selected" : ""}>All Centuries</option>
              <option value="21st" ${this.translatorCentury === "21st" ? "selected" : ""}>21st Century</option>
              <option value="20th" ${this.translatorCentury === "20th" ? "selected" : ""}>20th Century</option>
              <option value="19th" ${this.translatorCentury === "19th" ? "selected" : ""}>19th Century</option>
              <option value="18th" ${this.translatorCentury === "18th" ? "selected" : ""}>18th Century</option>
              <option value="17th" ${this.translatorCentury === "17th" ? "selected" : ""}>17th Century</option>
              <option value="16th" ${this.translatorCentury === "16th" ? "selected" : ""}>16th Century &amp; Earlier</option>
            </select>
          </div>
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <label for="translator-sort-select" style="font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; font-weight: 700;">Sort:</label>
            <select id="translator-sort-select" class="arena-select">
              <option value="curated" ${this.translatorSort === "curated" ? "selected" : ""}>Featured First</option>
              <option value="works" ${this.translatorSort === "works" ? "selected" : ""}>Most Works in Library</option>
              <option value="alpha" ${this.translatorSort === "alpha" ? "selected" : ""}>Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>
      ` : ""}

      <!-- Catalog Content Container -->
      <div id="catalog-content-area"></div>
    `;

    this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    this.attachEventListeners(containerEl);
  },

  renderActiveTabContent(contentArea) {
    if (!contentArea) return;
    if (this.activeTab === "texts") {
      this.renderTextsGrid(contentArea);
    } else if (this.activeTab === "authors") {
      this.renderAuthorsGrid(contentArea);
    } else if (this.activeTab === "translators") {
      this.renderTranslatorsGrid(contentArea);
    }
  },

  renderTextsGrid(contentArea) {
    const allTexts = CorpusLoader.getManifest();
    const collectionObj = COLLECTIONS.find(c => c.id === this.activeCollection) || COLLECTIONS[0];

    const filtered = allTexts.filter(text => {
      if (!collectionObj.match(text)) return false;

      if (this.minYearFilter > -2100 || this.maxYearFilter < 2000) {
        const textYear = parseYear(text.date);
        if (textYear < this.minYearFilter || textYear > this.maxYearFilter) return false;
      }

      if (this.filterLanguage !== "all") {
        const lang = text.language || "";
        if (this.filterLanguage === "English_All") {
          if (!/english/i.test(lang)) return false;
        } else if (this.filterLanguage === "French_All") {
          if (!/french|franco-italian/i.test(lang)) return false;
        } else if (!lang.toLowerCase().includes(this.filterLanguage.toLowerCase())) {
          return false;
        }
      }

      if (this.filterFormat !== "all" && !(text.format || "").includes(this.filterFormat)) {
        return false;
      }

      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase();
        const author = AUTHORS.find(a => a.id === text.authorId);
        const hay = `${text.title} ${text.originalTitle} ${text.description} ${text.authorId} ${author?.name || ""} ${text.language}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      contentArea.innerHTML = `
        <div class="card" style="text-align: center; padding: 3rem; color: var(--text-muted);">
          <h3>No texts matched the selected filters.</h3>
          <p style="margin: 0.5rem 0 1.25rem;">Try resetting the search keyword, date range, or collection filter.</p>
          <button class="btn btn-secondary btn-sm" id="btn-reset-catalog-filters">Reset Filters</button>
        </div>
      `;
      contentArea.querySelector("#btn-reset-catalog-filters")?.addEventListener("click", () => {
        this.activeCollection = "all";
        this.filterLanguage = "all";
        this.filterFormat = "all";
        this.minYearFilter = -2100;
        this.maxYearFilter = 2000;
        this.searchQuery = "";
        this.render(contentArea.parentElement);
      });
      return;
    }

    contentArea.innerHTML = `
      <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.75rem;">
        Showing <strong>${filtered.length}</strong> of ${allTexts.length} works
      </div>
      <div class="cards-grid">
        ${filtered.map(text => {
          const author = AUTHORS.find(a => a.id === text.authorId);
          const authorName = author ? author.name : text.authorId;
          const translationCount = text.sourceEditions ? text.sourceEditions.filter(e => e.type === "translation").length : 0;
          const langMeta = getLanguageMeta(text.language);
          const chosenPick = StorageService.getChosenEdition(text.id);

          return `
            <article class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">${escapeHtml(text.title)}</h3>
                  <div class="card-subtitle">${escapeHtml(text.originalTitle)} — ${escapeHtml(authorName)}</div>
                </div>
                <span class="pill ${langMeta.pillClass}" style="flex-shrink: 0;">${escapeHtml(text.language)}</span>
              </div>

              <div class="card-meta">
                <span class="pill pill-verse">${escapeHtml(text.format || "Verse")}</span>
                <span class="pill pill-gold">${escapeHtml(text.date)}</span>
                <span class="pill pill-commentary">${translationCount} Translations</span>
                ${chosenPick ? `<span class="pill pill-notes">✓ Picked: ${escapeHtml(chosenPick.editionName.split(" (")[0])}</span>` : ""}
                ${text.isCustom ? `<span class="pill pill-sample">Custom Text</span>` : ""}
              </div>

              <p class="card-body">${escapeHtml(text.description)}</p>

              <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem; font-family: var(--font-mono);">
                📍 Sample Passage: <strong>${escapeHtml(text.passageRef)}</strong>
              </div>

              <div class="card-footer" style="flex-wrap: wrap; gap: 0.35rem;">
                <a href="#/compare/${encodeURIComponent(text.id)}" class="btn btn-primary btn-sm">
                  <span>⚡ Compare</span>
                </a>
                <a href="#/texts/${encodeURIComponent(text.id)}" class="btn btn-secondary btn-sm" title="View details, manuscript info &amp; online editions">
                  <span>📖 Details</span>
                </a>
                ${text.isCustom ? `
                  <a href="#/import?edit=${encodeURIComponent(text.id)}" class="btn btn-ghost btn-sm" title="Edit custom text">✏️ Edit</a>
                  <button class="btn btn-ghost btn-sm btn-delete-custom" data-text-id="${escapeAttr(text.id)}" style="color: var(--accent-danger);">
                    🗑️ Delete
                  </button>
                ` : `
                  <a href="https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(text.title.replace(/\s*\([^)]*\)/g, ""))}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" title="Find free public domain editions on Project Gutenberg">
                    <span>🌐 Online ↗</span>
                  </a>
                `}
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;

    contentArea.querySelectorAll(".btn-delete-custom").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const textId = btn.dataset.textId;
        if (confirm("Delete this custom text from your library? This cannot be undone.")) {
          StorageService.deleteCustomText(textId);
          showToast("Custom text deleted", "info");
          this.renderTextsGrid(contentArea);
        }
      });
    });
  },

  renderAuthorsGrid(contentArea) {
    const manifest = CorpusLoader.getManifest();
    const countByAuthor = new Map();
    manifest.forEach(t => countByAuthor.set(t.authorId, (countByAuthor.get(t.authorId) || 0) + 1));

    const filtered = AUTHORS.filter(author => {
      const count = countByAuthor.get(author.id) || 0;
      if (!this.showEmptyAuthors && count === 0) return false;

      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase();
        return author.name.toLowerCase().includes(q) ||
               author.originalName.toLowerCase().includes(q) ||
               author.bio.toLowerCase().includes(q) ||
               author.language.toLowerCase().includes(q);
      }
      return true;
    });

    if (filtered.length === 0) {
      contentArea.innerHTML = `<div class="card" style="text-align: center; padding: 3rem; color: var(--text-muted);"><h3>No authors matched your search.</h3></div>`;
      return;
    }

    contentArea.innerHTML = `
      <div class="cards-grid">
        ${filtered.map(author => {
          const langMeta = getLanguageMeta(author.language);
          const count = countByAuthor.get(author.id) || 0;

          return `
            <article class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">${author.image} ${escapeHtml(author.name)}</h3>
                  <div class="card-subtitle">${escapeHtml(author.originalName)} (${escapeHtml(author.era)})</div>
                </div>
                <span class="pill ${langMeta.pillClass}" style="flex-shrink: 0;">${escapeHtml(author.language)}</span>
              </div>

              <div class="card-meta">
                <span class="pill pill-gold">${escapeHtml(author.period)}</span>
                <span class="pill pill-commentary">${count} ${count === 1 ? "Work" : "Works"}</span>
                ${author.genres.map(g => `<span class="pill pill-verse">${escapeHtml(g)}</span>`).join("")}
              </div>

              <p class="card-body">${escapeHtml(author.bio)}</p>

              <div class="card-footer">
                <a href="#/authors/${encodeURIComponent(author.id)}" class="btn btn-secondary btn-sm" style="width: 100%;">
                  View Works &amp; Translations &raquo;
                </a>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;
  },

  renderTranslatorsGrid(contentArea) {
    let filtered = TRANSLATORS.filter(t => {
      if (this.translatorCentury !== "all") {
        const c = (t.century || "").toLowerCase();
        if (this.translatorCentury === "16th") {
          if (!/16th|15th|14th/.test(c)) return false;
        } else if (!c.includes(this.translatorCentury)) {
          return false;
        }
      }

      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase();
        return t.name.toLowerCase().includes(q) ||
               (t.bio || "").toLowerCase().includes(q) ||
               (t.style || "").toLowerCase().includes(q) ||
               (t.notableWorks || []).some(w => w.toLowerCase().includes(q));
      }
      return true;
    });

    if (this.translatorSort === "works") {
      filtered = [...filtered].sort((a, b) => (b.editions?.length || 0) - (a.editions?.length || 0));
    } else if (this.translatorSort === "alpha") {
      filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / TRANSLATORS_PER_PAGE));
    if (this.translatorPage > totalPages) this.translatorPage = totalPages;
    const startIdx = (this.translatorPage - 1) * TRANSLATORS_PER_PAGE;
    const pageItems = filtered.slice(startIdx, startIdx + TRANSLATORS_PER_PAGE);

    if (filtered.length === 0) {
      contentArea.innerHTML = `<div class="card" style="text-align: center; padding: 3rem; color: var(--text-muted);"><h3>No translators matched your filter.</h3></div>`;
      return;
    }

    contentArea.innerHTML = `
      <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.75rem;">
        Showing <strong>${startIdx + 1}–${Math.min(startIdx + TRANSLATORS_PER_PAGE, filtered.length)}</strong> of <strong>${filtered.length}</strong> translators
      </div>
      <div class="cards-grid">
        ${pageItems.map(t => {
          const stylePills = (t.style || "")
            .split(/[,;/]+/)
            .map(s => s.trim())
            .filter(Boolean)
            .slice(0, 4);

          return `
            <article class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">✒️ ${escapeHtml(t.name)}</h3>
                  <div class="card-subtitle">${escapeHtml(t.dates)} (${escapeHtml(t.nationality)})</div>
                </div>
                <span class="pill pill-gold" style="flex-shrink: 0;">${escapeHtml(t.century)}</span>
              </div>

              <div class="card-meta">
                ${t.isCurated ? `<span class="pill pill-sample">Featured</span>` : ""}
                <span class="pill pill-verse">${t.editions?.length || 0} in Corpus</span>
                ${stylePills.map(s => `<span class="pill pill-commentary">${escapeHtml(s)}</span>`).join("")}
              </div>

              <p class="card-body">
                <strong>Approach:</strong> ${escapeHtml(t.approach)}<br/><br/>
                <span style="font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(t.bio)}</span>
              </p>

              <div style="font-size: 0.8rem; margin-bottom: 0.75rem;">
                <strong>Notable Editions:</strong><br/>
                <span style="color: var(--text-secondary); font-style: italic;">
                  ${escapeHtml((t.notableWorks || []).slice(0, 5).join(" • "))}
                </span>
              </div>

              <div class="card-footer">
                <a href="#/translators/${encodeURIComponent(t.id)}" class="btn btn-secondary btn-sm" style="width: 100%;">
                  View Translator Profile &raquo;
                </a>
              </div>
            </article>
          `;
        }).join("")}
      </div>

      ${totalPages > 1 ? `
        <div class="pagination-bar">
          <button class="btn btn-secondary btn-sm" id="btn-trans-prev" ${this.translatorPage <= 1 ? "disabled" : ""}>‹ Previous</button>
          <span style="font-size: 0.85rem; color: var(--text-secondary);">Page <strong>${this.translatorPage}</strong> of ${totalPages}</span>
          <button class="btn btn-secondary btn-sm" id="btn-trans-next" ${this.translatorPage >= totalPages ? "disabled" : ""}>Next ›</button>
        </div>
      ` : ""}
    `;

    contentArea.querySelector("#btn-trans-prev")?.addEventListener("click", () => {
      if (this.translatorPage > 1) {
        this.translatorPage--;
        this.renderTranslatorsGrid(contentArea);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    contentArea.querySelector("#btn-trans-next")?.addEventListener("click", () => {
      if (this.translatorPage < totalPages) {
        this.translatorPage++;
        this.renderTranslatorsGrid(contentArea);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  },

  attachEventListeners(containerEl) {
    // Route-synced tab switching
    containerEl.querySelectorAll("[data-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        this.activeTab = tab;
        const targetHash = tab === "texts" ? "#/catalog" : `#/${tab}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        } else {
          this.render(containerEl);
        }
      });
    });

    // Collections bar
    containerEl.querySelectorAll("[data-collection]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeCollection = btn.dataset.collection;
        this.render(containerEl);
      });
    });

    // Dual Year Range slider
    const minSlider = containerEl.querySelector("#catalog-year-min-slider");
    const maxSlider = containerEl.querySelector("#catalog-year-max-slider");
    const rangeBar = containerEl.querySelector("#dual-slider-range-bar");
    const yearLabel = containerEl.querySelector("#year-slider-label");

    const updateDualSlider = () => {
      let minVal = parseInt(minSlider.value, 10);
      let maxVal = parseInt(maxSlider.value, 10);
      if (minVal > maxVal) [minVal, maxVal] = [maxVal, minVal];

      this.minYearFilter = minVal;
      this.maxYearFilter = maxVal;

      if (yearLabel) yearLabel.textContent = formatYearRangeLabel(minVal, maxVal);
      if (rangeBar) {
        const totalSpan = 2000 - (-2100);
        const leftPercent = Math.max(0, Math.min(100, ((minVal - (-2100)) / totalSpan) * 100));
        const rightPercent = Math.max(0, Math.min(100, 100 - (((maxVal - (-2100)) / totalSpan) * 100)));
        rangeBar.style.left = `${leftPercent}%`;
        rangeBar.style.right = `${rightPercent}%`;
      }

      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    };

    if (minSlider && maxSlider) {
      minSlider.addEventListener("input", updateDualSlider);
      maxSlider.addEventListener("input", updateDualSlider);
    }

    containerEl.querySelector("#catalog-language-select")?.addEventListener("change", (e) => {
      this.filterLanguage = e.target.value;
      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    });

    containerEl.querySelectorAll("[data-fmt]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.filterFormat = btn.dataset.fmt;
        this.render(containerEl);
      });
    });

    containerEl.querySelector("#catalog-filter-input")?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value;
      this.translatorPage = 1;
      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    });

    containerEl.querySelector("#toggle-empty-authors")?.addEventListener("change", (e) => {
      this.showEmptyAuthors = e.target.checked;
      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    });

    containerEl.querySelector("#translator-century-select")?.addEventListener("change", (e) => {
      this.translatorCentury = e.target.value;
      this.translatorPage = 1;
      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    });

    containerEl.querySelector("#translator-sort-select")?.addEventListener("change", (e) => {
      this.translatorSort = e.target.value;
      this.translatorPage = 1;
      this.renderActiveTabContent(containerEl.querySelector("#catalog-content-area"));
    });

    containerEl.querySelector("#btn-open-importer")?.addEventListener("click", () => {
      window.location.hash = "#/import";
    });
  }
};
