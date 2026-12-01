// Drizzle ORM Canonical Schema for Convivium 2.0 (SQLite / LibSQL / Turso)

import { sqliteTable, text, integer, real, primaryKey } from "drizzle-orm/sqlite-core";

export const authors = sqliteTable("authors", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  originalName: text("original_name").notNull().default(""),
  language: text("language").notNull().default(""),
  era: text("era").notNull().default(""),
  period: text("period").notNull().default(""),
  bio: text("bio").notNull().default(""),
  genresJson: text("genres_json").notNull().default("[]"),
  icon: text("icon").notNull().default("🏛️")
});

export const works = sqliteTable("works", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  ctsUrn: text("cts_urn").notNull().default(""),
  title: text("title").notNull(),
  originalTitle: text("original_title").notNull().default(""),
  authorId: text("author_id").notNull(),
  language: text("language").notNull(),
  bcp47: text("bcp47").notNull().default("en"),
  dir: text("dir").notNull().default("ltr"),
  dateDisplay: text("date_display").notNull().default(""),
  yearSort: integer("year_sort").notNull().default(0),
  format: text("format").notNull().default("Verse"),
  genre: text("genre").notNull().default(""),
  description: text("description").notNull().default(""),
  passageRef: text("passage_ref").notNull().default(""),
  shard: text("shard").notNull().default("greek"),
  hasFullText: integer("has_full_text").notNull().default(0)
});

export const translators = sqliteTable("translators", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  dates: text("dates").notNull().default(""),
  nationality: text("nationality").notNull().default(""),
  century: text("century").notNull().default(""),
  style: text("style").notNull().default(""),
  approach: text("approach").notNull().default(""),
  bio: text("bio").notNull().default(""),
  isCurated: integer("is_curated").notNull().default(0)
});

export const editions = sqliteTable("editions", {
  id: text("id").primaryKey(),
  workId: text("work_id").notNull(),
  editionKey: text("edition_key").notNull(),
  translatorId: text("translator_id"),
  type: text("type").notNull(),
  name: text("name").notNull(),
  year: text("year").notNull().default(""),
  yearNum: integer("year_num").notNull().default(1970),
  format: text("format").notNull().default("Verse"),
  meter: text("meter").notNull().default(""),
  highlights: text("highlights").notNull().default(""),
  isbn: text("isbn").notNull().default(""),
  copyrightStatus: text("copyright_status").notNull().default("excerpt_fair_use"),
  sourceUrl: text("source_url").notNull().default(""),
  modernity: integer("modernity").notNull().default(50),
  poeticity: integer("poeticity").notNull().default(50),
  fidelity: integer("fidelity").notNull().default(60),
  concision: integer("concision").notNull().default(55)
});

export const sections = sqliteTable("sections", {
  id: text("id").primaryKey(),
  workId: text("work_id").notNull(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  orderIndex: integer("order_index").notNull().default(0)
});

export const sourceUnits = sqliteTable("source_units", {
  id: text("id").primaryKey(),
  workId: text("work_id").notNull(),
  sectionId: text("section_id").notNull(),
  urn: text("urn").notNull().default(""),
  ref: text("ref").notNull(),
  lineNum: integer("line_num").notNull().default(1),
  text: text("text").notNull(),
  literalGloss: text("literal_gloss").notNull().default(""),
  scansion: text("scansion").notNull().default(""),
  notes: text("notes").notNull().default(""),
  vocabJson: text("vocab_json").notNull().default("[]"),
  variantsJson: text("variants_json").notNull().default("[]"),
  orderIndex: integer("order_index").notNull().default(0)
});

export const translationUnits = sqliteTable("translation_units", {
  id: text("id").primaryKey(),
  workId: text("work_id").notNull(),
  editionId: text("edition_id").notNull(),
  sectionId: text("section_id").notNull(),
  ref: text("ref").notNull(),
  unitIndex: integer("unit_index").notNull().default(0),
  text: text("text").notNull()
});

export const alignmentLinks = sqliteTable("alignment_links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workId: text("work_id").notNull(),
  sectionId: text("section_id").notNull(),
  editionId: text("edition_id").notNull(),
  sourceStartIdx: integer("source_start_idx").notNull(),
  sourceEndIdx: integer("source_end_idx").notNull(),
  transStartIdx: integer("trans_start_idx").notNull(),
  transEndIdx: integer("trans_end_idx").notNull(),
  confidence: real("confidence").notNull().default(1.0),
  method: text("method").notNull().default("exact")
});

export const phraseAlignments = sqliteTable("phrase_alignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workId: text("work_id").notNull(),
  sectionId: text("section_id").notNull(),
  sourceUnitId: text("source_unit_id").notNull(),
  sourcePhrase: text("source_phrase").notNull(),
  editionId: text("edition_id").notNull(),
  targetPhrase: text("target_phrase").notNull()
});

export const cruxes = sqliteTable("cruxes", {
  id: text("id").primaryKey(),
  workId: text("work_id").notNull(),
  sourceUnitId: text("source_unit_id").notNull(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  explainer: text("explainer").notNull()
});

export const arenaRatings = sqliteTable(
  "arena_ratings",
  {
    workId: text("work_id").notNull(),
    editionId: text("edition_id").notNull(),
    elo: integer("elo").notNull().default(1200),
    wins: integer("wins").notNull().default(0),
    losses: integer("losses").notNull().default(0),
    matches: integer("matches").notNull().default(0),
    updatedAt: text("updated_at").notNull().default("")
  },
  (table) => [primaryKey({ columns: [table.workId, table.editionId] })]
);
