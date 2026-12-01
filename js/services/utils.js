// Convivium Shared Utilities: Escaping, Language/Script Metadata, Date Parsing, Toasts

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeAttr(str) {
  return escapeHtml(str);
}

export function debounce(fn, wait = 180) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function cleanTranslatorName(rawName) {
  if (!rawName) return "Unknown Translator";
  const clean = rawName.replace(/\s*\([^)]*\)/g, "").trim();
  return clean || rawName.trim();
}

export function formatPoeticLines(text) {
  if (!text) return "";
  return escapeHtml(text).replace(/\s*\/\s*/g, "<br/>");
}

/**
 * Parse historical date strings such as:
 * - "c. 725–675 BCE" -> -725
 * - "c. 5th Century BCE" -> -450
 * - "c. 6th – 4th Century BCE" -> -550
 * - "c. 11th – 12th Century CE" -> 1050
 * - "c. 4th–5th Century CE" -> 350
 * - "1879 CE" -> 1879
 */
export function parseYear(dateStr) {
  if (!dateStr) return 0;
  const str = String(dateStr);
  const isBCE = /\bBCE\b|\bBC\b/i.test(str);
  const isCentury = /century/i.test(str);
  const nums = str.match(/\d+/g);
  if (!nums || nums.length === 0) return 0;

  const first = parseInt(nums[0], 10);
  if (isCentury) {
    // 5th Century BCE -> midpoint -450; 11th Century CE -> midpoint 1050
    return isBCE ? -(first * 100 - 50) : (first - 1) * 100 + 50;
  }
  return isBCE ? -first : first;
}

export function formatSingleYear(year) {
  if (year < 0) return `${Math.abs(year)} BCE`;
  return `${year} CE`;
}

export function formatYearRangeLabel(minY, maxY) {
  if (minY <= -2100 && maxY >= 2000) return "All Eras (2100 BCE – 2000 CE)";
  return `${formatSingleYear(minY)} – ${formatSingleYear(maxY)}`;
}

/**
 * Language & script metadata for styling pills, BCP-47 lang attributes, and RTL support.
 */
export function getLanguageMeta(language = "") {
  const lang = String(language);
  const lower = lang.toLowerCase();

  if (lower.includes("greek")) {
    return { pillClass: "pill-greek", bcp47: "grc", dir: "ltr", group: "Ancient Greek" };
  }
  if (lower.includes("latin") || lower === "la") {
    return { pillClass: "pill-latin", bcp47: "la", dir: "ltr", group: "Latin" };
  }
  if (lower.includes("hebrew")) {
    return { pillClass: "pill-notes", bcp47: "he", dir: "rtl", group: "Hebrew" };
  }
  if (lower.includes("sanskrit") || lower === "sa") {
    return { pillClass: "pill-gold", bcp47: "sa", dir: "ltr", group: "Sanskrit" };
  }
  if (lower.includes("akkadian")) {
    return { pillClass: "pill-notes", bcp47: "akk", dir: "ltr", group: "Akkadian" };
  }
  if (lower.includes("chinese") || lower === "zh") {
    return { pillClass: "pill-verse", bcp47: "zh", dir: "ltr", group: "Chinese" };
  }
  if (lower.includes("persian")) {
    return { pillClass: "pill-gold", bcp47: "fa", dir: "ltr", group: "Persian" };
  }
  if (lower.includes("old english") || lower.includes("middle english") || lower.includes("early modern english")) {
    return { pillClass: "pill-commentary", bcp47: "en", dir: "ltr", group: "English" };
  }
  if (lower.includes("french") || lower.includes("franco-italian") || lower === "fr") {
    return { pillClass: "pill-prose", bcp47: "fr", dir: "ltr", group: "French" };
  }
  if (lower.includes("italian")) {
    return { pillClass: "pill-facing-text", bcp47: "it", dir: "ltr", group: "Italian" };
  }
  if (lower.includes("spanish")) {
    return { pillClass: "pill-gold", bcp47: "es", dir: "ltr", group: "Spanish" };
  }
  if (lower.includes("portuguese")) {
    return { pillClass: "pill-verse", bcp47: "pt", dir: "ltr", group: "Portuguese" };
  }
  if (lower.includes("german")) {
    return { pillClass: "pill-commentary", bcp47: "de", dir: "ltr", group: "German" };
  }
  if (lower.includes("russian")) {
    return { pillClass: "pill-sample", bcp47: "ru", dir: "ltr", group: "Russian" };
  }
  if (lower.includes("norwegian") || lower === "no") {
    return { pillClass: "pill-prose", bcp47: "no", dir: "ltr", group: "Norwegian" };
  }
  return { pillClass: "pill-prose", bcp47: "en", dir: "ltr", group: "Other" };
}

/**
 * Non-blocking toast notification helper.
 */
export function showToast(message, type = "info", durationMs = 3200) {
  let container = document.getElementById("convivium-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "convivium-toast-container";
    container.className = "toast-container";
    container.setAttribute("role", "status");
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }

  const icons = { info: "ℹ️", success: "✓", warning: "⚠️", error: "✕" };
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span>${icons[type] || icons.info}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "opacity 0.2s ease, transform 0.2s ease";
    setTimeout(() => toast.remove(), 220);
  }, durationMs);
}

/**
 * Reliable cross-origin / file:// clipboard copy helper.
 */
export async function copyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
