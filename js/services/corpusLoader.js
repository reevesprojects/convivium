// Convivium Lazy Corpus Loader
// Loads lightweight catalog metadata synchronously and dynamically imports full text shards on demand.

import { CATALOG_MANIFEST } from "../data/catalogManifest.js";
import { StorageService } from "./storage.js";

const SHARD_IMPORTERS = {
  greek: () => import("../data/texts/greek.js").then(m => m.GREEK_TEXTS),
  latin: () => import("../data/texts/latin.js").then(m => m.LATIN_TEXTS),
  nearEastern: () => import("../data/texts/nearEastern.js").then(m => m.NEAR_EASTERN_TEXTS),
  medievalRenaissance: () => import("../data/texts/medievalRenaissance.js").then(m => m.MEDIEVAL_RENAISSANCE_TEXTS),
  modern: () => import("../data/texts/modern.js").then(m => m.MODERN_TEXTS)
};

const loadedShards = new Map(); // shardName -> Promise<Array>
const textCache = new Map();    // textId -> raw text object

function mergeCustomColumns(baseText) {
  if (!baseText) return null;
  const customCols = StorageService.getCustomColumns(baseText.id);
  if (!customCols || customCols.length === 0) return baseText;

  const extraEditions = customCols.map(col => ({
    id: col.id,
    name: col.name,
    year: col.year || "Custom",
    type: "translation",
    format: col.format || "Custom",
    highlights: col.notes || "User-contributed translation column",
    isCustomColumn: true
  }));

  const segments = (baseText.segments || []).map((seg, idx) => {
    const mergedTrans = { ...(seg.translations || {}) };
    for (const col of customCols) {
      if (col.linesByRef && col.linesByRef[seg.ref] !== undefined) {
        mergedTrans[col.id] = col.linesByRef[seg.ref];
      } else if (Array.isArray(col.lines) && col.lines[idx] !== undefined) {
        mergedTrans[col.id] = col.lines[idx];
      }
    }
    return { ...seg, translations: mergedTrans };
  });

  return {
    ...baseText,
    sourceEditions: [...(baseText.sourceEditions || []), ...extraEditions],
    segments
  };
}

export const CorpusLoader = {
  /**
   * Synchronous metadata list for Catalog, Authors, Translators, and Detail views.
   */
  getManifest() {
    const customTexts = StorageService.getCustomTexts();
    return [...CATALOG_MANIFEST, ...customTexts].map(entry => {
      const customCols = StorageService.getCustomColumns(entry.id);
      if (!customCols.length) return entry;
      return {
        ...entry,
        sourceEditions: [
          ...(entry.sourceEditions || []),
          ...customCols.map(c => ({
            id: c.id,
            name: c.name,
            year: c.year || "Custom",
            type: "translation",
            format: c.format || "Custom",
            highlights: c.notes || "User-contributed translation column",
            isCustomColumn: true
          }))
        ]
      };
    });
  },

  getManifestEntry(textId) {
    return this.getManifest().find(t => t.id === textId) || null;
  },

  async loadShard(shardName) {
    if (!SHARD_IMPORTERS[shardName]) return [];
    if (!loadedShards.has(shardName)) {
      const promise = SHARD_IMPORTERS[shardName]().then(list => {
        list.forEach(t => textCache.set(t.id, t));
        return list;
      });
      loadedShards.set(shardName, promise);
    }
    return loadedShards.get(shardName);
  },

  /**
   * Load a single full text (with segments, notes, vocab, and merged custom columns) on demand.
   */
  async loadTextById(textId) {
    const custom = StorageService.getCustomTexts().find(t => t.id === textId);
    if (custom) return mergeCustomColumns(custom);

    if (textCache.has(textId)) {
      return mergeCustomColumns(textCache.get(textId));
    }

    const meta = CATALOG_MANIFEST.find(t => t.id === textId);
    if (!meta) return null;

    await this.loadShard(meta.shard);
    return mergeCustomColumns(textCache.get(textId) || null);
  },

  /**
   * Load all corpus shards (used by full-corpus verse search and random Arena).
   */
  async loadAllTexts() {
    await Promise.all(Object.keys(SHARD_IMPORTERS).map(s => this.loadShard(s)));
    const builtIn = CATALOG_MANIFEST.map(m => mergeCustomColumns(textCache.get(m.id))).filter(Boolean);
    const custom = StorageService.getCustomTexts().map(t => mergeCustomColumns(t));
    return [...builtIn, ...custom];
  }
};
