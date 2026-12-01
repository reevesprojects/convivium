// Convivium Translation Variance & Diff Service
// Supports active-column lexical variance, Unicode/contraction preservation, lightweight stemming, and baseline diffing.

import { escapeHtml } from "./utils.js";

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
  "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by",
  "can", "cannot", "can't", "could", "couldn't", "did", "didn't", "do", "does", "doesn't", "doing", "don't", "down",
  "during", "each", "few", "for", "from", "further", "had", "hadn't", "has", "hasn't", "have",
  "haven't", "having", "he", "he'd", "he'll", "he's", "her", "here", "hers", "herself", "him",
  "himself", "his", "how", "i", "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is", "isn't",
  "it", "it's", "its", "itself", "let's", "me", "more", "most", "mustn't", "my", "myself", "no",
  "nor", "not", "of", "off", "on", "once", "only", "or", "other", "ought", "our", "ours", "ourselves",
  "out", "over", "own", "same", "shan't", "she", "she'd", "she'll", "she's", "should", "shouldn't",
  "so", "some", "such", "than", "that", "that's", "the", "their", "theirs", "them", "themselves",
  "then", "there", "there's", "these", "they", "they'd", "they'll", "they're", "they've", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "wasn't", "we", "we'd",
  "we'll", "we're", "we've", "were", "weren't", "what", "what's", "when", "when's", "where",
  "where's", "which", "while", "who", "who's", "whom", "why", "why's", "with", "won't", "would",
  "wouldn't", "you", "you'd", "you'll", "you're", "you've", "your", "yours", "yourself", "yourselves",
  // Archaic / Early Modern English
  "thou", "thee", "thy", "thine", "ye", "hath", "doth", "art", "shalt", "wilt", "unto", "upon", "hast", "ere", "twixt", "o'er",
  // Middle English function words
  "þe", "þat", "þer", "þis", "watz", "hit", "hir", "wiþ", "fro", "ne",
  // French / Old French articles and pronouns
  "le", "la", "les", "un", "une", "des", "du", "de", "et", "ou", "en", "dans", "par", "pour", "sur", "avec", "qui", "que", "dont", "ce", "cet", "cette", "ces", "il", "elle", "ils", "elles", "pas", "se", "sa", "son", "ses", "li", "ad", "est", "fu", "tut"
]);

function normalizeToken(raw) {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^'+|'+$/g, "");
}

/**
 * Lightweight English morphological stemmer for matching inflected forms
 * (e.g. sing/sings/singing, wandered/wandering, cities/city).
 */
export function stemWord(word) {
  const clean = normalizeToken(word).replace(/'s$/i, "");
  if (clean.length <= 3) return clean;
  if (clean.endsWith("ies") && clean.length > 4) return clean.slice(0, -3) + "y";
  if (clean.endsWith("ing") && clean.length > 5) return clean.slice(0, -3).replace(/(.)\1$/, "$1");
  if (clean.endsWith("ied") && clean.length > 4) return clean.slice(0, -3) + "y";
  if (clean.endsWith("ed") && clean.length > 4) return clean.slice(0, -2).replace(/(.)\1$/, "$1");
  if (clean.endsWith("es") && clean.length > 4) return clean.slice(0, -2);
  if (clean.endsWith("s") && !clean.endsWith("ss") && clean.length > 3) return clean.slice(0, -1);
  return clean;
}

// Split preserving words with internal apostrophes and Unicode letters
const WORD_SPLIT_REGEX = /([\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*)/gu;

export function tokenize(text) {
  if (!text) return [];
  const matches = text.match(WORD_SPLIT_REGEX) || [];
  return matches.map(normalizeToken).filter(Boolean);
}

export function isStopWord(word) {
  const clean = normalizeToken(word);
  return clean.length <= 1 || STOP_WORDS.has(clean);
}

export const DiffService = {
  getSimilarityScore(textA, textB) {
    const tokensA = new Set(tokenize(textA).filter(w => !isStopWord(w)).map(stemWord));
    const tokensB = new Set(tokenize(textB).filter(w => !isStopWord(w)).map(stemWord));
    if (tokensA.size === 0 && tokensB.size === 0) return 1;
    if (tokensA.size === 0 || tokensB.size === 0) return 0;

    let intersection = 0;
    tokensA.forEach(token => {
      if (tokensB.has(token)) intersection++;
    });

    const union = new Set([...tokensA, ...tokensB]).size;
    return union > 0 ? intersection / union : 0;
  },

  /**
   * Highlight meaningful shared key terms vs distinct lexical choices.
   * @param {string} targetText - The translation text to highlight
   * @param {string[]} otherTranslationTexts - Texts of the OTHER active translations being compared
   * @param {{ baselineText?: string }} [options] - Optional baseline mode (compare against a single pinned edition/gloss)
   */
  highlightVariance(targetText, otherTranslationTexts = [], options = {}) {
    if (!targetText) return "";

    const baselineText = options.baselineText || null;

    const referenceStems = new Set();
    if (baselineText) {
      tokenize(baselineText).forEach(w => {
        if (!isStopWord(w)) referenceStems.add(stemWord(w));
      });
    } else {
      otherTranslationTexts.forEach(other => {
        tokenize(other).forEach(w => {
          if (!isStopWord(w)) referenceStems.add(stemWord(w));
        });
      });
    }

    const chunks = targetText.split(WORD_SPLIT_REGEX);
    return chunks.map((chunk, idx) => {
      // Odd indices are matched word tokens; even indices are delimiters/punctuation
      if (idx % 2 === 0) {
        return escapeHtml(chunk);
      }

      const norm = normalizeToken(chunk);
      if (!norm || isStopWord(norm)) {
        return escapeHtml(chunk);
      }

      const stem = stemWord(norm);
      const safeWord = escapeHtml(chunk);

      if (baselineText) {
        if (referenceStems.has(stem)) {
          return `<span class="diff-word diff-baseline-match" title="Matches baseline term: '${safeWord}'">${safeWord}</span>`;
        }
        return `<span class="diff-word diff-baseline-added" title="Diverges from baseline: '${safeWord}'">${safeWord}</span>`;
      }

      if (referenceStems.has(stem)) {
        return `<span class="diff-word diff-shared" title="Shared across active translations: '${safeWord}'">${safeWord}</span>`;
      }
      return `<span class="diff-word diff-distinct" title="Distinct lexical choice in this translation: '${safeWord}'">${safeWord}</span>`;
    }).join("");
  },

  getTextMetrics(text) {
    if (!text) return { words: 0, chars: 0, syllablesApprox: 0 };
    const tokens = tokenize(text);
    const syllables = tokens.reduce((acc, word) => {
      const matches = word.match(/[aeiouy]{1,2}/g);
      return acc + (matches ? Math.max(1, matches.length) : 1);
    }, 0);

    return {
      words: tokens.length,
      chars: text.length,
      syllablesApprox: syllables
    };
  }
};
