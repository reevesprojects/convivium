// Convivium Shareable Comparison & Verdict Card Modal
// Lets readers, book clubs, and educators select 2–4 translations on a passage,
// optionally mark a "Chosen Pick", copy formatted Markdown / share link, or download a PNG card via Canvas.

import { escapeHtml, escapeAttr, formatPoeticLines, showToast, copyToClipboard } from "../services/utils.js";
import { buildStudioHash } from "../services/studioHelpers.js";

function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const ShareCardModal = {
  modalEl: null,
  text: null,
  segment: null,
  selectedEdIds: [],
  verdictEdId: "",

  init() {
    if (!document.getElementById("share-card-modal-root")) {
      const root = document.createElement("div");
      root.id = "share-card-modal-root";
      root.innerHTML = `
        <div class="modal-overlay" id="share-card-overlay">
          <div class="modal-container" style="max-width: 760px;" role="dialog" aria-modal="true" aria-labelledby="share-card-title">
            <div class="modal-header">
              <div class="modal-title" id="share-card-title">🃏 Shareable Comparison Card</div>
              <button class="btn-icon" id="btn-close-share-card" aria-label="Close share card modal">✕</button>
            </div>
            <div class="modal-body" id="share-card-body"></div>
          </div>
        </div>
      `;
      document.body.appendChild(root);
      this.modalEl = document.getElementById("share-card-overlay");
      this.modalEl.addEventListener("click", (e) => {
        if (e.target === this.modalEl) this.close();
      });
      document.getElementById("btn-close-share-card").addEventListener("click", () => this.close());
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen()) this.close();
      });
    } else {
      this.modalEl = document.getElementById("share-card-overlay");
    }
  },

  isOpen() {
    return this.modalEl && this.modalEl.classList.contains("open");
  },

  open(text, segment, initialEdIds = [], verdictEdId = "") {
    if (!text || !segment) return;
    this.init();
    this.text = text;
    this.segment = segment;
    const transEds = (text.sourceEditions || []).filter(e => e.type === "translation" && segment.translations?.[e.id]);
    const validInit = initialEdIds.filter(id => transEds.some(e => e.id === id));
    this.selectedEdIds = validInit.length >= 2 ? validInit.slice(0, 4) : transEds.slice(0, Math.min(3, transEds.length)).map(e => e.id);
    this.verdictEdId = verdictEdId || "";
    this._renderBody();
    this.modalEl.classList.add("open");
  },

  close() {
    if (this.modalEl) this.modalEl.classList.remove("open");
  },

  _buildMarkdown() {
    const lines = [
      `### ${this.text.title} (${this.segment.ref}) — Translation Comparison`,
      `> *${this.segment.source.replace(/\s*\/\s*/g, " / ")}*`,
      ""
    ];
    for (const id of this.selectedEdIds) {
      const ed = this.text.sourceEditions.find(e => e.id === id);
      const txt = (this.segment.translations?.[id] || "").replace(/\s*\/\s*/g, " / ");
      const star = id === this.verdictEdId ? " 🏆 *(My Pick)*" : "";
      lines.push(`**${ed ? ed.name : id}**${star}`);
      lines.push(`> ${txt}`);
      lines.push("");
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}${buildStudioHash(this.text.id, { mode: "book", editions: this.selectedEdIds })}`;
    lines.push(`*Compared with Convivium:* ${shareUrl}`);
    return lines.join("\n");
  },

  _downloadPng() {
    const canvas = document.createElement("canvas");
    const width = 960;
    const pad = 48;
    const ctx = canvas.getContext("2d");

    // Measure height first
    ctx.font = "italic 22px Georgia, serif";
    const sourceLines = wrapCanvasText(ctx, this.segment.source.replace(/\s*\/\s*/g, " / "), width - pad * 2);

    const blocks = this.selectedEdIds.map(id => {
      const ed = this.text.sourceEditions.find(e => e.id === id);
      const txt = (this.segment.translations?.[id] || "").replace(/\s*\/\s*/g, " / ");
      ctx.font = "20px Georgia, serif";
      const wrapped = wrapCanvasText(ctx, txt, width - pad * 2 - 28);
      return { ed, wrapped, isPick: id === this.verdictEdId };
    });

    let height = 140 + sourceLines.length * 30 + 36;
    blocks.forEach(b => {
      height += 48 + b.wrapped.length * 28 + 24;
    });
    height += 54;

    canvas.width = width;
    canvas.height = height;

    // Background parchment card
    ctx.fillStyle = "#fbf7ee";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#c8b992";
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    // Header
    ctx.fillStyle = "#8c2d19";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("CONVIVIUM — TRANSLATION COMPARISON", pad, 56);

    ctx.fillStyle = "#2c251e";
    ctx.font = "bold 30px Georgia, serif";
    ctx.fillText(`${this.text.title}  (${this.segment.ref})`, pad, 96);

    // Source text
    ctx.fillStyle = "#5e5246";
    ctx.font = "italic 21px Georgia, serif";
    let y = 136;
    sourceLines.forEach(line => {
      ctx.fillText(line, pad, y);
      y += 30;
    });

    y += 18;
    blocks.forEach(b => {
      const boxH = 40 + b.wrapped.length * 28 + 14;
      ctx.fillStyle = b.isPick ? "#fff2c4" : "#ffffff";
      ctx.fillRect(pad, y, width - pad * 2, boxH);
      ctx.strokeStyle = b.isPick ? "#c59b27" : "#e6dcbe";
      ctx.lineWidth = b.isPick ? 2.5 : 1.5;
      ctx.strokeRect(pad, y, width - pad * 2, boxH);

      ctx.fillStyle = b.isPick ? "#8c2d19" : "#5e5246";
      ctx.font = "bold 16px sans-serif";
      const label = `${b.ed ? b.ed.name : ""}${b.isPick ? "  ★ MY PICK" : ""}`;
      ctx.fillText(label, pad + 16, y + 26);

      ctx.fillStyle = "#2c251e";
      ctx.font = "20px Georgia, serif";
      let ty = y + 54;
      b.wrapped.forEach(l => {
        ctx.fillText(l, pad + 16, ty);
        ty += 28;
      });
      y += boxH + 18;
    });

    ctx.fillStyle = "#8b7d6f";
    ctx.font = "13px sans-serif";
    ctx.fillText("Generated with Convivium — Comparative Translation Studio", pad, height - 26);

    const a = document.createElement("a");
    a.download = `convivium-${this.text.id}-${this.segment.ref.replace(/[^a-z0-9]/gi, "_")}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
    showToast("Downloaded PNG comparison card!", "success");
  },

  _renderBody() {
    const body = document.getElementById("share-card-body");
    const transEds = (this.text.sourceEditions || []).filter(e => e.type === "translation" && this.segment.translations?.[e.id]);

    body.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:1rem;">
        <div style="display:flex; flex-wrap:wrap; gap:0.4rem; align-items:center;">
          <span style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-right:0.25rem;">
            Include (2–4):
          </span>
          ${transEds.map(ed => {
            const active = this.selectedEdIds.includes(ed.id);
            return `<button type="button" class="edition-toggle-chip ${active ? "active" : ""}" data-sc-ed="${escapeAttr(ed.id)}">${escapeHtml(ed.name)}</button>`;
          }).join("")}
        </div>

        <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
          <label for="sc-verdict-select" style="font-size:0.78rem; font-weight:700; text-transform:uppercase; color:var(--text-muted);">
            Optional Winner Badge:
          </label>
          <select id="sc-verdict-select" class="arena-select">
            <option value="" ${this.verdictEdId === "" ? "selected" : ""}>No badge (neutral comparison)</option>
            ${this.selectedEdIds.map(id => {
              const ed = transEds.find(e => e.id === id);
              return `<option value="${escapeAttr(id)}" ${this.verdictEdId === id ? "selected" : ""}>🏆 ${escapeHtml(ed ? ed.name : id)}</option>`;
            }).join("")}
          </select>
        </div>

        <!-- Visual Preview -->
        <div class="share-card-preview">
          <div style="font-size:0.72rem; font-weight:700; letter-spacing:0.1em; color:var(--accent-primary); text-transform:uppercase;">
            Convivium • Translation Comparison
          </div>
          <h3 style="font-family:var(--font-title); font-size:1.35rem; margin:0.2rem 0 0.4rem;">
            ${escapeHtml(this.text.title)} <span style="font-size:0.9rem; color:var(--text-muted);">(${escapeHtml(this.segment.ref)})</span>
          </h3>
          <div style="font-family:var(--font-serif-cormorant); font-style:italic; color:var(--text-secondary); margin-bottom:0.85rem;">
            ${formatPoeticLines(this.segment.source)}
          </div>
          <div style="display:flex; flex-direction:column; gap:0.55rem;">
            ${this.selectedEdIds.map(id => {
              const ed = transEds.find(e => e.id === id);
              const isPick = id === this.verdictEdId;
              return `
                <div style="padding:0.7rem 0.9rem; border-radius:var(--radius-md); background:${isPick ? "var(--bg-highlight)" : "var(--bg-surface)"}; border:1.5px solid ${isPick ? "var(--color-gold)" : "var(--border-subtle)"};">
                  <div style="font-size:0.75rem; font-weight:700; color:${isPick ? "var(--accent-primary)" : "var(--text-muted)"}; margin-bottom:0.2rem;">
                    ${escapeHtml(ed ? ed.name : id)} ${isPick ? "🏆 MY PICK" : ""}
                  </div>
                  <div style="font-family:var(--user-font-family); font-size:1.05rem;">
                    ${formatPoeticLines(this.segment.translations?.[id] || "")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <!-- Export Actions -->
        <div style="display:flex; gap:0.55rem; flex-wrap:wrap; justify-content:flex-end;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-sc-copy-link">🔗 Copy Studio Link</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-sc-copy-md">📋 Copy Reddit/Markdown</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-sc-download-png">🖼️ Download PNG Card</button>
        </div>
      </div>
    `;

    body.querySelectorAll("[data-sc-ed]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.scEd;
        if (this.selectedEdIds.includes(id)) {
          if (this.selectedEdIds.length > 2) {
            this.selectedEdIds = this.selectedEdIds.filter(x => x !== id);
            if (this.verdictEdId === id) this.verdictEdId = "";
            this._renderBody();
          }
        } else if (this.selectedEdIds.length < 4) {
          this.selectedEdIds.push(id);
          this._renderBody();
        } else {
          showToast("Select up to 4 translations for a clean card", "info");
        }
      });
    });

    body.querySelector("#sc-verdict-select")?.addEventListener("change", (e) => {
      this.verdictEdId = e.target.value;
      this._renderBody();
    });

    body.querySelector("#btn-sc-copy-link")?.addEventListener("click", async () => {
      const url = `${window.location.origin}${window.location.pathname}${buildStudioHash(this.text.id, { mode: "book", editions: this.selectedEdIds })}`;
      const ok = await copyToClipboard(url);
      showToast(ok ? "Comparison link copied!" : "Could not copy link — copy from address bar", ok ? "success" : "warning");
    });

    body.querySelector("#btn-sc-copy-md")?.addEventListener("click", async () => {
      const ok = await copyToClipboard(this._buildMarkdown());
      showToast(ok ? "Markdown copied for Reddit / Discord / notes!" : "Clipboard blocked by browser", ok ? "success" : "warning");
    });

    body.querySelector("#btn-sc-download-png")?.addEventListener("click", () => {
      this._downloadPng();
    });
  }
};
