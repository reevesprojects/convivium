// Convivium Main Application Orchestrator & Router

import { CatalogView } from "./components/catalogView.js";
import { ParallelView } from "./components/parallelView.js";
import { InterlinearView } from "./components/interlinearView.js";
import { BookPreviewView } from "./components/bookPreviewView.js";
import { MatchmakerView } from "./components/matchmakerView.js";
import { ReadingListView } from "./components/readingListView.js";
import { DetailView } from "./components/detailView.js";
import { ImportModal } from "./components/importModal.js";
import { SearchModal } from "./components/searchModal.js";
import { SettingsModal } from "./components/settingsModal.js";
import { CommentaryDrawer } from "./components/commentaryDrawer.js";
import { ArenaView } from "./components/arenaView.js";

import { StorageService } from "./services/storage.js";
import { CorpusLoader } from "./services/corpusLoader.js";
import { AudioService } from "./services/audio.js";
import { escapeHtml, escapeAttr, showToast } from "./services/utils.js";

const App = {
  contentEl: null,
  currentRouteKey: "",

  init() {
    this.contentEl = document.getElementById("app-main-content");

    // Apply user settings (Theme, Fonts)
    SettingsModal.applyCurrentSettings();

    // Initialize global overlays
    SearchModal.init();
    SettingsModal.init();
    CommentaryDrawer.init();

    // Re-render active studio if layout settings (pin source, line numbers, dock drawer) change
    SettingsModal.onSettingsChanged = () => {
      if (window.location.hash.startsWith("#/compare/")) {
        this.handleRoute(false);
      }
      if (CommentaryDrawer.isOpen()) {
        CommentaryDrawer.applyDockState();
      }
    };

    this.setupGlobalEvents();

    window.addEventListener("hashchange", () => this.handleRoute(true));
    this.handleRoute(true);

    // Register offline-capable PWA Service Worker when served over HTTP(S)
    if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
      navigator.serviceWorker.register("./sw.js").catch(() => { });
    }
  },

  setupGlobalEvents() {
    document.getElementById("nav-search-trigger")?.addEventListener("click", () => {
      SearchModal.open();
    });

    document.getElementById("nav-settings-trigger")?.addEventListener("click", () => {
      SettingsModal.open();
    });
  },

  handleRoute(shouldScrollTop = true) {
    // Clean up studio global listeners & audio from previous route before mounting next view
    ParallelView.destroy();
    InterlinearView.destroy();
    BookPreviewView.destroy();
    MatchmakerView.destroy();
    AudioService.stop();

    const rawHash = window.location.hash || "#/catalog";
    const [pathPart, queryPart] = rawHash.split("?");
    const params = new URLSearchParams(queryPart || "");
    const segments = pathPart.replace(/^#\/?/, "").split("/");

    const rootRoute = segments[0] || "catalog";
    const paramId = segments[1] ? decodeURIComponent(segments[1]) : "";

    // Update active nav link
    document.querySelectorAll(".nav-link").forEach(link => {
      const href = link.getAttribute("href") || "";
      const isActive =
        href === `#/${rootRoute}` ||
        (rootRoute === "texts" && href === "#/catalog") ||
        (rootRoute === "compare" && href === "#/catalog") ||
        (pathPart === "" && href === "#/catalog");
      link.classList.toggle("active", isActive);
    });

    // Close commentary drawer when leaving compare routes or switching texts
    if (rootRoute !== "compare" || this.currentRouteKey !== `${rootRoute}:${paramId}`) {
      CommentaryDrawer.close();
    }
    this.currentRouteKey = `${rootRoute}:${paramId}`;

    // Route dispatch
    if (rootRoute === "compare" && paramId) {
      const mode = params.get("mode");
      this.contentEl.classList.add("fluid");

      const isMobile = window.innerWidth <= 640;
      const effectiveMode = mode || (isMobile ? "interlinear" : "parallel");

      if (effectiveMode === "book") {
        BookPreviewView.loadAndRender(this.contentEl, paramId, params);
      } else if (effectiveMode === "interlinear") {
        InterlinearView.loadAndRender(this.contentEl, paramId, params);
      } else {
        ParallelView.loadAndRender(this.contentEl, paramId, params);
      }
    } else if (rootRoute === "matchmaker") {
      this.contentEl.classList.remove("fluid");
      MatchmakerView.render(this.contentEl, paramId || "");
    } else if (rootRoute === "reading-list") {
      this.contentEl.classList.remove("fluid");
      ReadingListView.render(this.contentEl);
    } else if (rootRoute === "texts" && paramId) {
      this.contentEl.classList.remove("fluid");
      DetailView.renderTextDetail(this.contentEl, paramId);
    } else if (rootRoute === "authors") {
      this.contentEl.classList.remove("fluid");
      if (paramId) {
        DetailView.renderAuthorDetail(this.contentEl, paramId);
      } else {
        CatalogView.activeTab = "authors";
        CatalogView.render(this.contentEl);
      }
    } else if (rootRoute === "translators") {
      this.contentEl.classList.remove("fluid");
      if (paramId) {
        DetailView.renderTranslatorDetail(this.contentEl, paramId);
      } else {
        CatalogView.activeTab = "translators";
        CatalogView.render(this.contentEl);
      }
    } else if (rootRoute === "import") {
      this.contentEl.classList.remove("fluid");
      ImportModal.render(this.contentEl, params);
    } else if (rootRoute === "bookmarks") {
      this.contentEl.classList.remove("fluid");
      this.renderBookmarksView();
    } else if (rootRoute === "arena") {
      this.contentEl.classList.remove("fluid");
      ArenaView.render(this.contentEl, paramId || "");
    } else {
      this.contentEl.classList.remove("fluid");
      CatalogView.activeTab = "texts";
      CatalogView.render(this.contentEl);
    }

    if (shouldScrollTop && !params.get("segment")) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  },

  renderBookmarksView() {
    const bookmarks = StorageService.getBookmarks();
    const notesObj = StorageService.getAllNotes();
    const noteEntries = Object.entries(notesObj);
    const manifest = CorpusLoader.getManifest();
    const titleById = new Map(manifest.map(t => [t.id, t.title]));

    this.contentEl.innerHTML = `
      <div style="max-width: 960px; margin: 0 auto;">
        <div class="section-header" style="flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <h2 class="section-title">⭐ Saved Passages &amp; Personal Notes</h2>
            <p style="color: var(--text-secondary); font-size: 0.95rem; margin-top: 0.25rem;">
              Quick access to verses you've bookmarked and annotated across the library.
            </p>
          </div>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
            ${(bookmarks.length > 0 || noteEntries.length > 0) ? `
              <button class="btn btn-secondary btn-sm" id="btn-export-bookmarks-md">📝 Export Study Sheet (.md)</button>
            ` : ""}
            <a href="#/catalog" class="btn btn-secondary btn-sm">&larr; Back to Catalog</a>
          </div>
        </div>

        <h3 style="font-family: var(--font-title); font-size: 1.2rem; margin-bottom: 0.75rem;">Bookmarked Verses (${bookmarks.length})</h3>
        ${bookmarks.length === 0 ? `
          <div class="card" style="text-align: center; padding: 2.5rem; margin-bottom: 2rem;">
            <h4>No Bookmarks Saved Yet</h4>
            <p style="color: var(--text-muted); margin: 0.5rem 0 1.25rem;">Click the ☆ Bookmark button on any verse in Parallel Studio, Interlinear Mode, or the Commentary Drawer.</p>
            <a href="#/compare/homer-odyssey" class="btn btn-primary btn-sm">Start Reading Homer's Odyssey</a>
          </div>
        ` : `
          <div class="cards-grid" style="margin-bottom: 2rem;">
            ${bookmarks.map(b => `
              <div class="card">
                <div class="card-header">
                  <h3 class="card-title">${escapeHtml(b.textTitle)}</h3>
                  <span class="pill pill-gold">${escapeHtml(b.segmentRef)}</span>
                </div>
                <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem;">
                  Saved on ${new Date(b.timestamp).toLocaleDateString()}
                </div>
                <div class="card-footer">
                  <a href="#/compare/${encodeURIComponent(b.textId)}?segment=${encodeURIComponent(b.segmentRef)}" class="btn btn-primary btn-sm">
                    Open in Studio &raquo;
                  </a>
                  <button class="btn btn-ghost btn-sm btn-remove-bookmark" data-text-id="${escapeAttr(b.textId)}" data-ref="${escapeAttr(b.segmentRef)}" style="color: var(--accent-danger);">
                    🗑️ Remove
                  </button>
                </div>
              </div>
            `).join("")}
          </div>
        `}

        <h3 style="font-family: var(--font-title); font-size: 1.2rem; margin-bottom: 0.75rem;">Personal Study Notes (${noteEntries.length})</h3>
        ${noteEntries.length === 0 ? `
          <div class="card" style="text-align: center; padding: 2rem; color: var(--text-muted);">
            Click any verse in the studio to jot auto-saved personal study notes in the Commentary Drawer.
          </div>
        ` : `
          <div class="cards-grid">
            ${noteEntries.map(([key, text]) => {
      const [textId, ...refParts] = key.split(":");
      const ref = refParts.join(":");
      const title = titleById.get(textId) || textId;
      return `
                <div class="card">
                  <div class="card-header">
                    <h3 class="card-title">${escapeHtml(title)}</h3>
                    <span class="pill pill-notes">${escapeHtml(ref)}</span>
                  </div>
                  <p class="card-body" style="white-space: pre-wrap;">${escapeHtml(text)}</p>
                  <div class="card-footer">
                    <a href="#/compare/${encodeURIComponent(textId)}?segment=${encodeURIComponent(ref)}" class="btn btn-secondary btn-sm">
                      Open Note in Studio &raquo;
                    </a>
                  </div>
                </div>
              `;
    }).join("")}
          </div>
        `}
      </div>
    `;

    this.contentEl.querySelectorAll(".btn-remove-bookmark").forEach(btn => {
      btn.addEventListener("click", () => {
        StorageService.removeBookmark(btn.dataset.textId, btn.dataset.ref);
        showToast("Bookmark removed", "info");
        this.renderBookmarksView();
      });
    });

    this.contentEl.querySelector("#btn-export-bookmarks-md")?.addEventListener("click", () => {
      const md = StorageService.exportStudyNotesMarkdown(manifest);
      const blob = new Blob([md], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `convivium-study-notes-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported Markdown study sheet", "success");
    });
  }
};

document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
