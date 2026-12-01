// Convivium Multi-Corpus Search Service
// Lazy-loads full shards on demand, supports diacritic-insensitive & Greek-romanized matching + highlighting, and indexes personal notes.

import { AUTHORS } from "../data/authors.js";
import { TRANSLATORS } from "../data/translators.js";
import { CorpusLoader } from "./corpusLoader.js";
import { StorageService } from "./storage.js";
import { escapeHtml } from "./utils.js";

const GREEK_LATIN_MAP = {
  α: "a", β: "b", γ: "g", δ: "d", ε: "e", ζ: "z", η: "e", θ: "th",
  ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p",
  ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "ph", χ: "ch", ψ: "ps", ω: "o"
};

export function normalizeText(str) {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function romanizeGreek(str) {
  const norm = normalizeText(str);
  if (!norm) return "";
  let out = "";
  for (const ch of norm) {
    out += GREEK_LATIN_MAP[ch] ?? ch;
  }
  return out;
}

function matchesQuery(field, normQuery, isLatinQuery) {
  if (!field) return false;
  const norm = normalizeText(field);
  if (norm.includes(normQuery)) return true;
  if (isLatinQuery && /[\u0370-\u03ff\u1f00-\u1fff]/.test(field)) {
    return romanizeGreek(field).includes(normQuery);
  }
  return false;
}

export const SearchService = {
  async search(rawQuery) {
    if (!rawQuery || rawQuery.trim().length < 2) {
      return { query: "", authors: [], translators: [], texts: [], segments: [], notes: [] };
    }

    const query = rawQuery.trim();
    const normQuery = normalizeText(query);
    const isLatinQuery = /^[a-z\s'-]+$/.test(normQuery);
    const allTexts = await CorpusLoader.loadAllTexts();
    const titleById = new Map(allTexts.map(t => [t.id, t.title]));

    const results = {
      query,
      authors: [],
      translators: [],
      texts: [],
      segments: [],
      notes: []
    };

    // 1. Search Authors
    AUTHORS.forEach(author => {
      const matchName = matchesQuery(author.name, normQuery, isLatinQuery);
      const matchOrig = matchesQuery(author.originalName, normQuery, isLatinQuery);
      const matchBio = matchesQuery(author.bio, normQuery, isLatinQuery);
      if (matchName || matchOrig || matchBio) {
        results.authors.push({
          ...author,
          matchField: matchName ? "Name" : matchOrig ? "Original Name" : "Biography"
        });
      }
    });

    // 2. Search Translators
    TRANSLATORS.forEach(translator => {
      const matchName = matchesQuery(translator.name, normQuery, isLatinQuery);
      const matchBio = matchesQuery(translator.bio, normQuery, isLatinQuery);
      const matchApproach = matchesQuery(translator.approach, normQuery, isLatinQuery);
      if (matchName || matchBio || matchApproach) {
        results.translators.push({
          ...translator,
          matchField: matchName ? "Name" : matchApproach ? "Translation Approach" : "Biography"
        });
      }
    });

    // 3. Search Texts & Segments
    allTexts.forEach(text => {
      const matchTitle = matchesQuery(text.title, normQuery, isLatinQuery);
      const matchOrig = matchesQuery(text.originalTitle, normQuery, isLatinQuery);
      const matchDesc = matchesQuery(text.description, normQuery, isLatinQuery);
      const matchTags = text.tags && text.tags.some(t => matchesQuery(t, normQuery, isLatinQuery));
      if (matchTitle || matchOrig || matchDesc || matchTags) {
        results.texts.push({
          ...text,
          matchField: matchTitle ? "Title" : matchOrig ? "Original Title" : matchTags ? "Tag" : "Description"
        });
      }

      if (text.segments) {
        text.segments.forEach(seg => {
          let segmentMatched = false;
          let matchContext = "";
          let matchSource = "";

          if (matchesQuery(seg.source, normQuery, isLatinQuery)) {
            segmentMatched = true;
            matchSource = `Original (${text.language})`;
            matchContext = seg.source;
          }

          if (!segmentMatched && seg.literal && matchesQuery(seg.literal, normQuery, isLatinQuery)) {
            segmentMatched = true;
            matchSource = "Literal Gloss";
            matchContext = seg.literal;
          }

          if (!segmentMatched && seg.translations) {
            for (const [transKey, transLine] of Object.entries(seg.translations)) {
              if (matchesQuery(transLine, normQuery, isLatinQuery)) {
                segmentMatched = true;
                const edition = text.sourceEditions?.find(e => e.id === transKey);
                matchSource = edition ? edition.name : transKey;
                matchContext = transLine;
                break;
              }
            }
          }

          if (!segmentMatched && seg.notes && matchesQuery(seg.notes, normQuery, isLatinQuery)) {
            segmentMatched = true;
            matchSource = "Commentary Note";
            matchContext = seg.notes;
          }

          if (!segmentMatched && seg.vocab) {
            const vocabMatch = seg.vocab.find(v =>
              matchesQuery(v.word, normQuery, isLatinQuery) ||
              matchesQuery(v.lemma, normQuery, isLatinQuery) ||
              matchesQuery(v.meaning, normQuery, isLatinQuery)
            );
            if (vocabMatch) {
              segmentMatched = true;
              matchSource = `Vocabulary (${vocabMatch.lemma}: ${vocabMatch.meaning})`;
              matchContext = `${vocabMatch.word} (${vocabMatch.lemma}) — ${vocabMatch.meaning}`;
            }
          }

          if (segmentMatched) {
            results.segments.push({
              textId: text.id,
              textTitle: text.title,
              segmentRef: seg.ref,
              lineNum: seg.lineNum,
              matchSource,
              matchContext,
              segment: seg
            });
          }
        });
      }
    });

    // 4. Search Personal Study Notes
    const userNotes = StorageService.getAllNotes();
    Object.entries(userNotes).forEach(([key, noteText]) => {
      if (matchesQuery(noteText, normQuery, isLatinQuery)) {
        const [textId, ...refParts] = key.split(":");
        const segmentRef = refParts.join(":");
        results.notes.push({
          textId,
          textTitle: titleById.get(textId) || textId,
          segmentRef,
          noteText
        });
      }
    });

    return results;
  },

  /**
   * Diacritic-insensitive and Greek-transliteration-aware HTML-safe match highlighting.
   * Maps normalized/romanized character positions back to original string indices.
   */
  highlightMatch(text, query) {
    if (!text) return "";
    if (!query || !query.trim()) return escapeHtml(text);

    const normQuery = normalizeText(query);
    if (!normQuery) return escapeHtml(text);

    const origChars = Array.from(text);

    const findRanges = (useRomanizedGreek) => {
      const normChars = [];
      const origIndices = [];

      origChars.forEach((ch, origIdx) => {
        const stripped = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        for (const sCh of Array.from(stripped)) {
          const mapped = useRomanizedGreek ? (GREEK_LATIN_MAP[sCh] ?? sCh) : sCh;
          for (const mCh of Array.from(mapped)) {
            normChars.push(mCh);
            origIndices.push(origIdx);
          }
        }
      });

      const normStr = normChars.join("");
      const ranges = [];
      let searchFrom = 0;

      while (searchFrom <= normStr.length - normQuery.length) {
        const idx = normStr.indexOf(normQuery, searchFrom);
        if (idx === -1) break;
        const startOrig = origIndices[idx];
        const endOrig = origIndices[idx + normQuery.length - 1] + 1;
        ranges.push([startOrig, endOrig]);
        searchFrom = idx + normQuery.length;
      }
      return ranges;
    };

    let ranges = findRanges(false);
    if (ranges.length === 0 && /^[a-z\s'-]+$/.test(normQuery)) {
      ranges = findRanges(true);
    }

    if (ranges.length === 0) return escapeHtml(text);

    let out = "";
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start < cursor) continue;
      out += escapeHtml(origChars.slice(cursor, start).join(""));
      out += `<mark class="search-highlight">${escapeHtml(origChars.slice(start, end).join(""))}</mark>`;
      cursor = end;
    }
    out += escapeHtml(origChars.slice(cursor).join(""));
    return out;
  }
};
