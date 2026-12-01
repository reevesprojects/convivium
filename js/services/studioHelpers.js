// Convivium Shared Studio Helpers
// Shared URL state sync, section deep-link resolution, lexicon word wrapping, and popover handling.

import { escapeHtml, escapeAttr, getLanguageMeta } from "./utils.js";

export function buildStudioHash(textId, { mode, section, segment, editions, baseline } = {}) {
  const params = new URLSearchParams();
  if (mode && mode !== "parallel") params.set("mode", mode);
  if (section) params.set("section", section);
  if (segment) params.set("segment", segment);
  if (Array.isArray(editions) && editions.length > 0) {
    params.set("editions", editions.join(","));
  }
  if (baseline) params.set("baseline", baseline);
  const qs = params.toString();
  return `#/compare/${encodeURIComponent(textId)}${qs ? "?" + qs : ""}`;
}

export function syncStudioUrlSilently(textId, state) {
  const newHash = buildStudioHash(textId, state);
  if (window.location.hash !== newHash) {
    try {
      window.history.replaceState(null, "", newHash);
    } catch {
      // Fallback safely on file:// or restricted origins where replaceState throws SecurityError
    }
  }
}

/**
 * Resolve which section contains targetSegmentRef if sections exist.
 */
export function resolveSectionId(text, requestedSection, targetSegmentRef, fallbackSection) {
  if (!text?.sections || text.sections.length === 0) return null;
  const validIds = new Set(text.sections.map(s => s.id));

  if (targetSegmentRef) {
    const matchingSec = text.sections.find(
      s => Array.isArray(s.segmentRefs) && s.segmentRefs.includes(targetSegmentRef)
    );
    if (matchingSec) return matchingSec.id;
  }

  if (requestedSection && validIds.has(requestedSection)) {
    return requestedSection;
  }

  if (fallbackSection && validIds.has(fallbackSection)) {
    return fallbackSection;
  }

  return text.sections[0].id;
}

/**
 * Safely format source text with poetic line breaks and Unicode-boundary lexicon spans.
 */
export function renderSourceWithLexicon(sourceText, vocab = []) {
  if (!sourceText) return "";

  // Escape HTML first and convert poetic virgules (/) into placeholders before wrapping words
  const BR_TOKEN = "\u0000BR\u0000";
  let text = String(sourceText).replace(/\s*\/\s*/g, BR_TOKEN);

  if (!vocab || vocab.length === 0) {
    return escapeHtml(text).split(BR_TOKEN).join("<br/>");
  }

  // Sort longer vocabulary words first to prevent partial prefix matches
  const sortedVocab = [...vocab]
    .filter(v => v && v.word)
    .sort((a, b) => b.word.length - a.word.length);

  // Find non-overlapping matches in the raw string using Unicode letter/number boundaries
  const matches = [];
  for (const v of sortedVocab) {
    const escaped = v.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?<![\\p{L}\\p{N}\\u0300-\\u036f])(${escaped})(?![\\p{L}\\p{N}\\u0300-\\u036f])`, "gu");
    let m;
    while ((m = regex.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = matches.some(existing => start < existing.end && end > existing.start);
      if (!overlaps) {
        matches.push({ start, end, word: m[0], vocab: v });
      }
    }
  }

  matches.sort((a, b) => a.start - b.start);

  let html = "";
  let cursor = 0;
  for (const item of matches) {
    html += escapeHtml(text.slice(cursor, item.start));
    html += `<span class="lexicon-word" tabindex="0" role="button" data-lemma="${escapeAttr(item.vocab.lemma || "")}" data-meaning="${escapeAttr(item.vocab.meaning || "")}" data-link="${escapeAttr(item.vocab.link || "")}">${escapeHtml(item.word)}</span>`;
    cursor = item.end;
  }
  html += escapeHtml(text.slice(cursor));

  return html.split(BR_TOKEN).join("<br/>");
}

let activePopoverCleanup = null;

export function closeLexiconPopover() {
  document.querySelectorAll(".lexicon-popover").forEach(p => p.remove());
  if (activePopoverCleanup) {
    activePopoverCleanup();
    activePopoverCleanup = null;
  }
}

export function attachLexiconPopovers(containerEl) {
  const openPopoverFor = (wordEl) => {
    closeLexiconPopover();

    const popover = document.createElement("div");
    popover.className = "lexicon-popover";
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", `Lexicon entry for ${wordEl.textContent}`);

    const link = wordEl.dataset.link || "";
    const safeLink = /^https?:\/\//i.test(link) ? escapeAttr(link) : "";

    popover.innerHTML = `
      <div class="lexicon-popover-header">
        <span class="lexicon-popover-word">${escapeHtml(wordEl.textContent)}</span>
        <button class="btn-icon btn-close-lexicon" aria-label="Close lexicon popover" style="width: 20px; height: 20px; font-size: 0.75rem;">✕</button>
      </div>
      <div class="lexicon-popover-lemma">Lemma: <strong>${escapeHtml(wordEl.dataset.lemma || "")}</strong></div>
      <div class="lexicon-popover-meaning">${escapeHtml(wordEl.dataset.meaning || "")}</div>
      ${safeLink ? `<a href="${safeLink}" target="_blank" rel="noopener noreferrer" class="lexicon-popover-link">Logeion / Lexicon Entry &raquo;</a>` : ""}
    `;

    document.body.appendChild(popover);
    const rect = wordEl.getBoundingClientRect();
    popover.style.top = `${rect.bottom + window.scrollY + 6}px`;
    popover.style.left = `${Math.min(window.innerWidth - 300, Math.max(10, rect.left + window.scrollX))}px`;

    popover.querySelector(".btn-close-lexicon")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeLexiconPopover();
    });

    const onDocClick = (evt) => {
      if (!popover.contains(evt.target) && evt.target !== wordEl) {
        closeLexiconPopover();
      }
    };
    const onDocKey = (evt) => {
      if (evt.key === "Escape") closeLexiconPopover();
    };

    setTimeout(() => {
      document.addEventListener("click", onDocClick);
      document.addEventListener("keydown", onDocKey);
    }, 10);

    activePopoverCleanup = () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onDocKey);
    };
  };

  containerEl.querySelectorAll(".lexicon-word").forEach(wordEl => {
    wordEl.addEventListener("click", (e) => {
      e.stopPropagation();
      openPopoverFor(wordEl);
    });
    wordEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        openPopoverFor(wordEl);
      }
    });
  });
}

/**
 * Sort translation edition IDs chronologically by publication year (keeping source column first).
 */
export function sortEditionsChronologically(editionIds, sourceEditions = []) {
  const edMap = new Map(sourceEditions.map(e => [e.id, e]));
  return [...editionIds].sort((a, b) => {
    const edA = edMap.get(a);
    const edB = edMap.get(b);
    if (edA?.type === "source" && edB?.type !== "source") return -1;
    if (edB?.type === "source" && edA?.type !== "source") return 1;
    const yrA = parseInt(String(edA?.year || "").match(/\d{3,4}/)?.[0] || "9999", 10);
    const yrB = parseInt(String(edB?.year || "").match(/\d{3,4}/)?.[0] || "9999", 10);
    return yrA - yrB;
  });
}

export { getLanguageMeta };
