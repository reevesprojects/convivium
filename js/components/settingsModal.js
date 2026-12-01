// Convivium Settings, Studio Preferences & Data Backup Modal Component

import { StorageService } from "../services/storage.js";
import { CorpusLoader } from "../services/corpusLoader.js";
import { showToast } from "../services/utils.js";

export const SettingsModal = {
  modalEl: null,
  previousFocus: null,
  onSettingsChanged: null, // Optional callback invoked by App when layout settings change

  init() {
    if (!document.getElementById("settings-modal-root")) {
      const root = document.createElement("div");
      root.id = "settings-modal-root";
      root.innerHTML = `
        <div class="modal-overlay" id="settings-modal-overlay">
          <div class="modal-container" style="max-width: 560px;" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
            <div class="modal-header">
              <div class="modal-title" id="settings-modal-title">⚙️ Reading &amp; Studio Preferences</div>
              <button class="btn-icon" id="btn-close-settings" aria-label="Close settings">✕</button>
            </div>
            <div class="modal-body" id="settings-modal-body">
              <!-- Dynamic form -->
            </div>
            <div class="modal-footer">
              <button class="btn btn-secondary btn-sm" id="btn-reset-settings">Reset to Defaults</button>
              <button class="btn btn-primary btn-sm" id="btn-save-settings">Done</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(root);

      this.modalEl = document.getElementById("settings-modal-overlay");

      this.modalEl.addEventListener("click", (e) => {
        if (e.target === this.modalEl) this.close();
      });
      document.getElementById("btn-close-settings").addEventListener("click", () => this.close());
      document.getElementById("btn-save-settings").addEventListener("click", () => this.close());
      document.getElementById("btn-reset-settings").addEventListener("click", () => {
        localStorage.removeItem("convivium_settings");
        this.applyCurrentSettings();
        this.renderForm();
        if (typeof this.onSettingsChanged === "function") this.onSettingsChanged();
        showToast("Preferences reset to defaults", "info");
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen()) {
          this.close();
        }
      });
    } else {
      this.modalEl = document.getElementById("settings-modal-overlay");
    }
  },

  isOpen() {
    return this.modalEl && this.modalEl.classList.contains("open");
  },

  open() {
    this.init();
    this.previousFocus = document.activeElement;
    this.renderForm();
    this.modalEl.classList.add("open");
  },

  close() {
    if (this.modalEl) {
      this.modalEl.classList.remove("open");
      if (this.previousFocus && typeof this.previousFocus.focus === "function") {
        this.previousFocus.focus();
      }
    }
  },

  renderForm() {
    const settings = StorageService.getSettings();
    const body = document.getElementById("settings-modal-body");

    body.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 1.35rem;">
        <!-- Theme Selection -->
        <div>
          <label style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); display: block; margin-bottom: 0.5rem;">
            Display Theme
          </label>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem;">
            <button class="btn btn-secondary btn-sm ${settings.theme === "parchment" ? "active" : ""}" data-set-theme="parchment" style="justify-content: flex-start;">
              📜 Parchment (Sepia)
            </button>
            <button class="btn btn-secondary btn-sm ${settings.theme === "scholar-dark" ? "active" : ""}" data-set-theme="scholar-dark" style="justify-content: flex-start;">
              🌙 Scholar Dark
            </button>
            <button class="btn btn-secondary btn-sm ${settings.theme === "athenian-obsidian" ? "active" : ""}" data-set-theme="athenian-obsidian" style="justify-content: flex-start;">
              🏛️ Athenian Obsidian
            </button>
            <button class="btn btn-secondary btn-sm ${settings.theme === "modern-light" ? "active" : ""}" data-set-theme="modern-light" style="justify-content: flex-start;">
              ☀️ Modern Light
            </button>
          </div>
        </div>

        <!-- Typography Selection -->
        <div>
          <label for="setting-font-family" style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); display: block; margin-bottom: 0.5rem;">
            Text Font Family
          </label>
          <select id="setting-font-family" style="width: 100%; padding: 0.5rem; background-color: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md);">
            <option value="cormorant" ${settings.fontFamily === "cormorant" ? "selected" : ""}>Cormorant Garamond (Classical Elegance)</option>
            <option value="garamond" ${settings.fontFamily === "garamond" ? "selected" : ""}>EB Garamond (Standard Scholarly)</option>
            <option value="cardo" ${settings.fontFamily === "cardo" ? "selected" : ""}>Cardo (Optimized for Polytonic Greek/Latin)</option>
            <option value="system-serif" ${settings.fontFamily === "system-serif" ? "selected" : ""}>System Serif (Georgia / Times)</option>
          </select>
        </div>

        <!-- Font Size & Line Height -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
          <div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 0.35rem;">
              <label for="setting-font-size" style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted);">
                Font Size
              </label>
              <span id="font-size-val" style="font-family: var(--font-mono); font-size: 0.82rem;">${settings.fontSize}px</span>
            </div>
            <input type="range" id="setting-font-size" min="14" max="26" value="${settings.fontSize}" style="width: 100%; accent-color: var(--accent-primary);" />
          </div>

          <div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 0.35rem;">
              <label for="setting-line-height" style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted);">
                Line Spacing
              </label>
              <span id="line-height-val" style="font-family: var(--font-mono); font-size: 0.82rem;">${settings.lineHeight}</span>
            </div>
            <input type="range" id="setting-line-height" min="1.3" max="2.3" step="0.1" value="${settings.lineHeight}" style="width: 100%; accent-color: var(--accent-primary);" />
          </div>
        </div>

        <!-- Studio Layout Toggles -->
        <div style="border-top: 1px solid var(--border-subtle); padding-top: 1rem; display: flex; flex-direction: column; gap: 0.65rem;">
          <span style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted);">
            Studio Layout Options
          </span>
          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.9rem; cursor: pointer;">
            <span>📌 Pin Original Source Column on Horizontal Scroll</span>
            <input type="checkbox" id="setting-pinned-original" ${settings.pinnedOriginal !== false ? "checked" : ""} />
          </label>
          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.9rem; cursor: pointer;">
            <span>🔢 Show Line Numbers &amp; Passage References</span>
            <input type="checkbox" id="setting-line-numbers" ${settings.showLineNumbers !== false ? "checked" : ""} />
          </label>
          <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.9rem; cursor: pointer;">
            <span>◫ Dock Commentary Panel Side-by-Side (Wide Screens)</span>
            <input type="checkbox" id="setting-docked-drawer" ${settings.dockedDrawer ? "checked" : ""} />
          </label>
        </div>

        <!-- Study Data Backup & Export -->
        <div style="border-top: 1px solid var(--border-subtle); padding-top: 1rem;">
          <span style="font-weight: 700; font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); display: block; margin-bottom: 0.5rem;">
            Personal Library &amp; Notes Backup
          </span>
          <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">💾 Export JSON Backup</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-export-md">📝 Export Notes (.md)</button>
            <label class="btn btn-secondary btn-sm" style="cursor: pointer;">
              📂 Restore Backup
              <input type="file" id="input-import-json" accept="application/json,.json" style="display: none;" />
            </label>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll("[data-set-theme]").forEach(btn => {
      btn.addEventListener("click", () => {
        StorageService.updateSetting("theme", btn.dataset.setTheme);
        this.applyCurrentSettings();
        this.renderForm();
      });
    });

    body.querySelector("#setting-font-family").addEventListener("change", (e) => {
      StorageService.updateSetting("fontFamily", e.target.value);
      this.applyCurrentSettings();
    });

    body.querySelector("#setting-font-size").addEventListener("input", (e) => {
      body.querySelector("#font-size-val").textContent = `${e.target.value}px`;
      StorageService.updateSetting("fontSize", parseInt(e.target.value, 10));
      this.applyCurrentSettings();
    });

    body.querySelector("#setting-line-height").addEventListener("input", (e) => {
      body.querySelector("#line-height-val").textContent = e.target.value;
      StorageService.updateSetting("lineHeight", parseFloat(e.target.value));
      this.applyCurrentSettings();
    });

    body.querySelector("#setting-pinned-original").addEventListener("change", (e) => {
      StorageService.updateSetting("pinnedOriginal", e.target.checked);
      if (typeof this.onSettingsChanged === "function") this.onSettingsChanged();
    });

    body.querySelector("#setting-line-numbers").addEventListener("change", (e) => {
      StorageService.updateSetting("showLineNumbers", e.target.checked);
      if (typeof this.onSettingsChanged === "function") this.onSettingsChanged();
    });

    body.querySelector("#setting-docked-drawer").addEventListener("change", (e) => {
      StorageService.updateSetting("dockedDrawer", e.target.checked);
      if (typeof this.onSettingsChanged === "function") this.onSettingsChanged();
    });

    body.querySelector("#btn-export-json").addEventListener("click", () => {
      const payload = StorageService.exportUserData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `convivium-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported JSON backup", "success");
    });

    body.querySelector("#btn-export-md").addEventListener("click", () => {
      const md = StorageService.exportStudyNotesMarkdown(CorpusLoader.getManifest());
      const blob = new Blob([md], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `convivium-study-notes-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported Markdown study sheet", "success");
    });

    body.querySelector("#input-import-json").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (StorageService.importUserData(parsed)) {
          this.applyCurrentSettings();
          this.renderForm();
          if (typeof this.onSettingsChanged === "function") this.onSettingsChanged();
          showToast("Backup restored successfully", "success");
        } else {
          showToast("Invalid backup file format", "error");
        }
      } catch (err) {
        showToast("Could not parse JSON backup file", "error");
      }
    });
  },

  applyCurrentSettings() {
    const settings = StorageService.getSettings();
    document.documentElement.setAttribute("data-theme", settings.theme || "parchment");

    let fontVar = "var(--font-serif-cormorant)";
    if (settings.fontFamily === "garamond") fontVar = "var(--font-serif-garamond)";
    else if (settings.fontFamily === "cardo") fontVar = "var(--font-serif-cardo)";
    else if (settings.fontFamily === "system-serif") fontVar = "Georgia, 'Times New Roman', serif";

    document.documentElement.style.setProperty("--user-font-family", fontVar);
    document.documentElement.style.setProperty("--user-font-size", `${settings.fontSize}px`);
    document.documentElement.style.setProperty("--user-line-height", `${settings.lineHeight}`);
  }
};
