// Convivium Classical Meter & Scansion Engine

import { escapeHtml } from "./utils.js";

export const ScansionService = {
  METERS: {
    "Dactylic Hexameter": {
      name: "Dactylic Hexameter",
      feet: 6,
      schema: "– ⏕ | – ⏕ | – ⏕ | – ⏕ | – ⏑ ⏑ | – ⏓",
      description: "Epic meter of Homer and Virgil: six feet of dactyls (– ⏑ ⏑) or spondees (– –), with a principal caesura usually in the 3rd foot."
    },
    "Hendecasyllabic": {
      name: "Phalaecian Hendecasyllabic",
      feet: 5,
      schema: "– – | – ⏑ ⏑ | – ⏑ | – ⏑ | – ⏓",
      description: "Eleven-syllable lyric meter popularized by Catullus (base + dactyl + two trochees + anceps)."
    },
    "Elegiac Couplet": {
      name: "Elegiac Couplet",
      feet: 6,
      schema: "– ⏕ | – ⏕ | – ⏕ | – ⏕ | – ⏑ ⏑ | – ⏓  /  – ⏕ | – ⏕ | – || – ⏑ ⏑ | – ⏑ ⏑ | ⏓",
      description: "Alternating dactylic hexameter and dactylic pentameter, standard for Roman love elegy and epigram."
    },
    "Iambic Trimeter": {
      name: "Iambic Trimeter",
      feet: 3,
      schema: "⏓ – ⏑ – | ⏓ – ⏑ – | ⏓ – ⏑ ⏓",
      description: "Standard dramatic meter for Greek tragedy dialogue (Aeschylus, Sophocles, Euripides)."
    },
    "Sapphic Stanza": {
      name: "Sapphic Stanza",
      feet: 4,
      schema: "– ⏑ – ⏓ – || ⏑ ⏑ – ⏑ – ⏓ (×3) + – ⏑ ⏑ – ⏓",
      description: "Aeolic lyric meter invented by Sappho: three hendecasyllabic lines followed by a short Adonic clausula."
    },
    "Greater Asclepiadean": {
      name: "Greater Asclepiadean",
      feet: 5,
      schema: "– – | – ⏑ ⏑ – || – ⏑ ⏑ – || – ⏑ ⏑ – | ⏑ –",
      description: "Aeolic choriambic lyric meter favored by Horace in Odes (e.g., 1.11 Carpe Diem)."
    },
    "Terza Rima": {
      name: "Terza Rima (Hendecasyllable)",
      feet: 5,
      schema: "ABA BCB CDC (11-syllable Italian hendecasyllables)",
      description: "Interlocking three-line rhyme scheme invented by Dante Alighieri for the Divine Comedy."
    },
    "Alexandrine": {
      name: "French Alexandrine",
      feet: 4,
      schema: "6 syllables || 6 syllables (12-syllable rhymed couplets)",
      description: "Classical French dramatic and lyric meter with a medial caesura (hémistiche)."
    },
    "Alliterative Verse": {
      name: "Old English Alliterative Verse",
      feet: 4,
      schema: "a x || a x  (four stressed lifts, medial caesura)",
      description: "Germanic accentual meter of Beowulf: two half-lines joined by head-stave alliteration across the caesura."
    },
    "Iambic Pentameter": {
      name: "Iambic Pentameter",
      feet: 5,
      schema: "⏑ – | ⏑ – | ⏑ – | ⏑ – | ⏑ –",
      description: "Five iambic feet per line, foundational for English blank verse and heroic couplets."
    }
  },

  /**
   * Look up a work/segment's meter metadata. Returns null for prose works.
   */
  getMeterInfo(meterHint = "", formatHint = "") {
    const combined = `${meterHint || ""} ${formatHint || ""}`.toLowerCase();
    if (!combined.trim() || (combined.includes("prose") && !combined.includes("verse"))) {
      return null;
    }
    if (combined.includes("elegiac")) return this.METERS["Elegiac Couplet"];
    if (combined.includes("hexameter")) return this.METERS["Dactylic Hexameter"];
    if (combined.includes("hendecasyllab") && !combined.includes("terza")) return this.METERS["Hendecasyllabic"];
    if (combined.includes("trimeter")) return this.METERS["Iambic Trimeter"];
    if (combined.includes("sapphic")) return this.METERS["Sapphic Stanza"];
    if (combined.includes("asclepiad")) return this.METERS["Greater Asclepiadean"];
    if (combined.includes("terza rima")) return this.METERS["Terza Rima"];
    if (combined.includes("alexandrine")) return this.METERS["Alexandrine"];
    if (combined.includes("alliterative")) return this.METERS["Alliterative Verse"];
    if (combined.includes("pentameter")) return this.METERS["Iambic Pentameter"];
    return null;
  },

  /**
   * Format a verified scansion string with highlighted feet and caesura markers.
   */
  formatScansionDisplay(scansionStr) {
    if (!scansionStr) return "";
    const normalized = String(scansionStr).replace(/‖/g, "||");
    return normalized
      .split("||")
      .map(half =>
        half
          .split("|")
          .map(foot => `<span class="scansion-foot">${escapeHtml(foot.trim())}</span>`)
          .join(`<span class="scansion-divider">|</span>`)
      )
      .join(`<span class="scansion-caesura" title="Principal Caesura (Pause)">‖</span>`);
  },

  /**
   * Return rich HTML for a segment's scansion or (if unannotated) clearly labeled metrical schema.
   * Never fabricates a fake hexameter scansion for non-hexameter or prose works.
   */
  renderSegmentScansion(segment, text) {
    if (!segment) return null;
    if (segment.scansion) {
      return {
        isExact: true,
        label: segment.meter || text?.format || "Scansion",
        html: this.formatScansionDisplay(segment.scansion)
      };
    }

    const sourceEd = text?.sourceEditions?.find(e => e.type === "source");
    const info = this.getMeterInfo(segment.meter || sourceEd?.meter, text?.format);
    if (!info) return null;

    return {
      isExact: false,
      label: info.name,
      description: info.description,
      html: `${this.formatScansionDisplay(info.schema)}<span class="scansion-schema-note">(reference schema)</span>`
    };
  }
};
