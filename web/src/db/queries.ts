import { eq, asc, desc, and, sql } from "drizzle-orm";
import { db } from "./client";
import {
  authors,
  works,
  translators,
  editions,
  sections,
  sourceUnits,
  translationUnits,
  alignmentLinks,
  phraseAlignments,
  cruxes,
  arenaRatings
} from "./schema";

export interface BestForBadge {
  icon: string;
  badge: string;
  reason: string;
}

export function computeBestForBadges(edList: (typeof editions.$inferSelect)[]) {
  const trans = edList.filter((e) => e.type === "translation");
  const map: Record<string, BestForBadge[]> = {};
  const add = (id: string, icon: string, badge: string, reason: string) => {
    map[id] ??= [];
    if (map[id].length < 2 && !map[id].some((b) => b.badge === badge)) {
      map[id].push({ icon, badge, reason });
    }
  };

  const firstTime = [...trans].sort(
    (a, b) => b.modernity * 0.55 + b.concision * 0.3 + b.fidelity * 0.15 - (a.modernity * 0.55 + a.concision * 0.3 + a.fidelity * 0.15)
  )[0];
  if (firstTime) add(firstTime.id, "⚡", "Best First-Time Read", "Accessible modern diction with smooth pacing");

  const study =
    [...trans]
      .sort((a, b) => b.fidelity - a.fidelity)
      .find((e) => e.id !== firstTime?.id) || trans[0];
  if (study) add(study.id, "🎓", "Best for Study", "Close fidelity to original structure and syntax");

  const aloud = [...trans]
    .filter((e) => !/prose/i.test(e.format))
    .sort((a, b) => b.poeticity * 0.6 + b.modernity * 0.4 - (a.poeticity * 0.6 + a.modernity * 0.4))
    .find((e) => e.id !== firstTime?.id && e.id !== study?.id);
  if (aloud) add(aloud.id, "🔊", "Best Read Aloud", "Strong rhythmic cadence built for spoken delivery");

  const freePd = [...trans]
    .filter((e) => e.copyrightStatus === "public_domain")
    .sort((a, b) => b.modernity - a.modernity)[0];
  if (freePd) add(freePd.id, "📖", "Best Free Edition", `Public domain (${freePd.year}) — free to read & download`);

  return map;
}

export async function getAllWorksSummary() {
  const [workRows, authorRows, edRows] = await Promise.all([
    db.select().from(works).orderBy(asc(works.yearSort)),
    db.select().from(authors),
    db.select().from(editions)
  ]);

  const authorMap = new Map(authorRows.map((a) => [a.id, a]));
  const edCountMap = new Map<string, number>();
  for (const ed of edRows) {
    if (ed.type === "translation") {
      edCountMap.set(ed.workId, (edCountMap.get(ed.workId) || 0) + 1);
    }
  }

  return workRows.map((w) => ({
    ...w,
    authorName: authorMap.get(w.authorId)?.name || w.authorId,
    translationCount: edCountMap.get(w.id) || 0
  }));
}

export async function getWorkDetail(slug: string) {
  const [work] = await db.select().from(works).where(eq(works.slug, slug)).limit(1);
  if (!work) return null;

  const [[author], edList, secList, cruxList, ratings] = await Promise.all([
    db.select().from(authors).where(eq(authors.id, work.authorId)).limit(1),
    db.select().from(editions).where(eq(editions.workId, work.id)).orderBy(asc(editions.type), desc(editions.yearNum)),
    db.select().from(sections).where(eq(sections.workId, work.id)).orderBy(asc(sections.orderIndex)),
    db.select().from(cruxes).where(eq(cruxes.workId, work.id)),
    db.select().from(arenaRatings).where(eq(arenaRatings.workId, work.id)).orderBy(desc(arenaRatings.elo))
  ]);

  // Hydrate crux source unit + translations
  const hydratedCruxes = await Promise.all(
    cruxList.map(async (c) => {
      const [su] = await db.select().from(sourceUnits).where(eq(sourceUnits.id, c.sourceUnitId)).limit(1);
      if (!su) return null;
      const links = await db
        .select()
        .from(alignmentLinks)
        .where(and(eq(alignmentLinks.sectionId, su.sectionId), eq(alignmentLinks.sourceStartIdx, su.orderIndex)));
      const tUnits = await db.select().from(translationUnits).where(eq(translationUnits.sectionId, su.sectionId));
      const tByEdIdx = new Map<string, string>();
      for (const tu of tUnits) {
        tByEdIdx.set(`${tu.editionId}:${tu.unitIndex}`, tu.text);
      }

      const renderings: Record<string, string> = {};
      for (const lk of links) {
        const parts: string[] = [];
        for (let j = lk.transStartIdx; j <= lk.transEndIdx; j++) {
          const txt = tByEdIdx.get(`${lk.editionId}:${j}`);
          if (txt) parts.push(txt);
        }
        if (parts.length) renderings[lk.editionId] = parts.join(" ");
      }
      return { ...c, sourceUnit: su, renderings };
    })
  );

  return {
    work,
    author: author || null,
    editions: edList,
    sections: secList,
    badges: computeBestForBadges(edList),
    cruxes: hydratedCruxes.filter((x): x is NonNullable<typeof x> => Boolean(x)),
    ratings
  };
}

export async function getSectionAlignedData(workSlug: string, sectionSlug?: string) {
  const detail = await getWorkDetail(workSlug);
  if (!detail) return null;

  const activeSection =
    (sectionSlug ? detail.sections.find((s) => s.slug === sectionSlug) : null) || detail.sections[0];
  if (!activeSection) return null;

  const [sUnits, tUnits, links, phrases] = await Promise.all([
    db.select().from(sourceUnits).where(eq(sourceUnits.sectionId, activeSection.id)).orderBy(asc(sourceUnits.orderIndex)),
    db.select().from(translationUnits).where(eq(translationUnits.sectionId, activeSection.id)).orderBy(asc(translationUnits.unitIndex)),
    db.select().from(alignmentLinks).where(eq(alignmentLinks.sectionId, activeSection.id)).orderBy(asc(alignmentLinks.sourceStartIdx)),
    db.select().from(phraseAlignments).where(eq(phraseAlignments.sectionId, activeSection.id))
  ]);

  // Group translation units by editionId -> unitIndex -> text
  const transByEdition: Record<string, { ref: string; unitIndex: number; text: string }[]> = {};
  for (const tu of tUnits) {
    transByEdition[tu.editionId] ??= [];
    transByEdition[tu.editionId].push({ ref: tu.ref, unitIndex: tu.unitIndex, text: tu.text });
  }

  // Group alignment links by editionId
  const linksByEdition: Record<
    string,
    {
      sourceStartIdx: number;
      sourceEndIdx: number;
      transStartIdx: number;
      transEndIdx: number;
      confidence: number;
      method: string;
    }[]
  > = {};
  for (const lk of links) {
    linksByEdition[lk.editionId] ??= [];
    linksByEdition[lk.editionId].push({
      sourceStartIdx: lk.sourceStartIdx,
      sourceEndIdx: lk.sourceEndIdx,
      transStartIdx: lk.transStartIdx,
      transEndIdx: lk.transEndIdx,
      confidence: lk.confidence,
      method: lk.method
    });
  }

  // Group phrase alignments by sourceUnitId
  const phrasesBySourceUnit: Record<string, { sourcePhrase: string; editionId: string; targetPhrase: string }[]> = {};
  for (const p of phrases) {
    phrasesBySourceUnit[p.sourceUnitId] ??= [];
    phrasesBySourceUnit[p.sourceUnitId].push({
      sourcePhrase: p.sourcePhrase,
      editionId: p.editionId,
      targetPhrase: p.targetPhrase
    });
  }

  // Only list editions that actually have aligned units in this section (+ source edition)
  const availableEditionIds = new Set(Object.keys(linksByEdition));
  const sectionEditions = detail.editions.filter(
    (e) => e.type === "source" || availableEditionIds.has(e.id)
  );

  return {
    work: detail.work,
    author: detail.author,
    sections: detail.sections,
    activeSection,
    editions: sectionEditions,
    allWorkEditions: detail.editions,
    badges: detail.badges,
    sourceUnits: sUnits.map((u) => ({
      ...u,
      vocab: JSON.parse(u.vocabJson || "[]") as { word: string; lemma: string; meaning: string; link?: string }[],
      variants: JSON.parse(u.variantsJson || "[]") as { reading: string; source: string; meaning: string; editorialNote?: string }[]
    })),
    transByEdition,
    linksByEdition,
    phrasesBySourceUnit
  };
}

export async function getAllAuthorsWithCounts() {
  const [authorRows, workRows] = await Promise.all([
    db.select().from(authors).orderBy(asc(authors.name)),
    db.select({ id: works.id, authorId: works.authorId }).from(works)
  ]);
  const counts = new Map<string, number>();
  for (const w of workRows) counts.set(w.authorId, (counts.get(w.authorId) || 0) + 1);
  return authorRows
    .map((a) => ({ ...a, genres: JSON.parse(a.genresJson || "[]") as string[], workCount: counts.get(a.id) || 0 }))
    .filter((a) => a.workCount > 0);
}

export async function getAuthorDetail(id: string) {
  const [author] = await db.select().from(authors).where(eq(authors.id, id)).limit(1);
  if (!author) return null;
  const authorWorks = await db.select().from(works).where(eq(works.authorId, id));
  return { ...author, genres: JSON.parse(author.genresJson || "[]") as string[], works: authorWorks };
}

export async function getAllTranslators() {
  return db.select().from(translators).orderBy(desc(translators.isCurated), asc(translators.name));
}

export async function getTranslatorDetail(slug: string) {
  const [tr] = await db.select().from(translators).where(eq(translators.slug, slug)).limit(1);
  if (!tr) return null;
  const trEds = await db
    .select({ edition: editions, work: works })
    .from(editions)
    .innerJoin(works, eq(editions.workId, works.id))
    .where(eq(editions.translatorId, tr.id));
  return { translator: tr, editions: trEds };
}

export async function recordArenaVote(workId: string, winnerEditionId: string, loserEditionId: string) {
  const [wRow] = await db
    .select()
    .from(arenaRatings)
    .where(and(eq(arenaRatings.workId, workId), eq(arenaRatings.editionId, winnerEditionId)))
    .limit(1);
  const [lRow] = await db
    .select()
    .from(arenaRatings)
    .where(and(eq(arenaRatings.workId, workId), eq(arenaRatings.editionId, loserEditionId)))
    .limit(1);

  const w = wRow || { workId, editionId: winnerEditionId, elo: 1200, wins: 0, losses: 0, matches: 0 };
  const l = lRow || { workId, editionId: loserEditionId, elo: 1200, wins: 0, losses: 0, matches: 0 };

  const K = 32;
  const expW = 1 / (1 + Math.pow(10, (l.elo - w.elo) / 400));
  const newWElo = Math.round(w.elo + K * (1 - expW));
  const newLElo = Math.round(l.elo + K * (0 - (1 - expW)));
  const now = new Date().toISOString();

  await db
    .insert(arenaRatings)
    .values({ workId, editionId: winnerEditionId, elo: newWElo, wins: w.wins + 1, losses: w.losses, matches: w.matches + 1, updatedAt: now })
    .onConflictDoUpdate({
      target: [arenaRatings.workId, arenaRatings.editionId],
      set: { elo: newWElo, wins: w.wins + 1, matches: w.matches + 1, updatedAt: now }
    });

  await db
    .insert(arenaRatings)
    .values({ workId, editionId: loserEditionId, elo: newLElo, wins: l.wins, losses: l.losses + 1, matches: l.matches + 1, updatedAt: now })
    .onConflictDoUpdate({
      target: [arenaRatings.workId, arenaRatings.editionId],
      set: { elo: newLElo, losses: l.losses + 1, matches: l.matches + 1, updatedAt: now }
    });

  const leaderboard = await db
    .select({ rating: arenaRatings, edition: editions })
    .from(arenaRatings)
    .innerJoin(editions, eq(arenaRatings.editionId, editions.id))
    .where(eq(arenaRatings.workId, workId))
    .orderBy(desc(arenaRatings.elo));

  return {
    winner: { editionId: winnerEditionId, elo: newWElo },
    loser: { editionId: loserEditionId, elo: newLElo },
    leaderboard
  };
}

export async function getCorpusStats() {
  const [[wCount], [eCount], [uCount], [lCount], [pCount]] = await Promise.all([
    db.select({ c: sql<number>`count(*)` }).from(works),
    db.select({ c: sql<number>`count(*)` }).from(editions),
    db.select({ c: sql<number>`count(*)` }).from(sourceUnits),
    db.select({ c: sql<number>`count(*)` }).from(alignmentLinks),
    db.select({ c: sql<number>`count(*)` }).from(phraseAlignments)
  ]);
  return {
    works: Number(wCount?.c || 0),
    editions: Number(eCount?.c || 0),
    sourceUnits: Number(uCount?.c || 0),
    alignmentLinks: Number(lCount?.c || 0),
    phraseAlignments: Number(pCount?.c || 0)
  };
}
