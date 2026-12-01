// Convivium Reader Decision Engine:
// Style Profiling, "Best For..." Badges, Reading-Feel Pacing Stats,
// Cross-Work Taste Profile Matching, and Curated Famous Crux Showcases.

import { DiffService, tokenize } from "./diff.js";
import { StorageService } from "./storage.js";

const ARCHAIC_WORDS = new Set([
  "thou", "thee", "thy", "thine", "ye", "hath", "doth", "art", "shalt", "wilt",
  "unto", "hast", "ere", "twixt", "o'er", "whilst", "wherefore", "thence",
  "hither", "thither", "methinks", "forsooth", "verily", "lo", "behold",
  "smote", "spake", "quoth", "nay", "yea", "canst", "wouldst", "shouldst", "dost"
]);

// Curated Famous Crux Showcases for iconic works (plain-English reader explanations)
export const FAMOUS_CRUXES = {
  "homer-odyssey": [
    {
      ref: "1.1",
      title: "The First Word: 'Polytropos' (πολύτροπον)",
      greekOrSource: "Ἄνδρα μοι ἔννεπε, Μοῦσα, πολύτροπον",
      explainer: "Homer's very first adjective for Odysseus—polytropos ('many-turned')—sets the entire tone of a translation. Does Odysseus sound clever, morally slippery, suffering, or heroic? Compare Emily Wilson's sharp 'complicated man', Fagles's rhythmic 'man of twists and turns', and Lattimore's literal 'man of many ways'."
    }
  ],
  "homer-iliad": [
    {
      ref: "1.1",
      title: "The Opening Word: 'Mēnis' (Μῆνιν — Wrath / Rage)",
      greekOrSource: "Μῆνιν ἄειδε, θεά, Πηληϊάδεω Ἀχιλῆος",
      explainer: "Mēnis is not ordinary anger—it is cosmic, god-like wrath. Notice whether each translator leads immediately with 'Rage' or 'Wrath' (preserving Homer's thunderous first word) or softens the opening with English syntax."
    }
  ],
  "virgil-aeneid": [
    {
      ref: "1.1",
      title: "Arma virumque cano — 'Arms and the Man'",
      greekOrSource: "Arma virumque cano, Troiae qui primus ab oris",
      explainer: "The most famous opening line in Latin literature balances epic war ('arma') with human destiny ('virum'). Translators must choose between stately classical resonance (Dryden, Mandelbaum) and lean, urgent momentum (Fagles, Ruden, Bartsch)."
    }
  ],
  "dante-inferno": [
    {
      ref: "1.1",
      title: "Nel mezzo del cammin — Entering the Dark Wood",
      greekOrSource: "Nel mezzo del cammin di nostra vita",
      explainer: "Dante's interlocking terza rima rhyme scheme creates a famous dilemma: keep strict rhyming music (Ciardi, Sayers, Pinsky) or sacrifice rhyme for crystalline literal imagery and speed (Mandelbaum, Hollander, Kirkpatrick)?"
    }
  ],
  "beowulf": [
    {
      ref: "1",
      title: "Hwæt! — The Storyteller's Call to Attention",
      greekOrSource: "Hwæt. We Gardena in geardagum",
      explainer: "The single syllable 'Hwæt!' is the ultimate litmus test of a Beowulf translation—ranging from Victorian 'Lo!' (Gummere), to Seamus Heaney's famous Irish 'So.', to Maria Dahvana Headley's bold modern 'Bro!'."
    }
  ],
  "horace-odes-1-11": [
    {
      ref: "1.11.8",
      title: "Carpe diem — 'Seize / Pluck the Day'",
      greekOrSource: "carpe diem, quam minimum credula postero",
      explainer: "Latin 'carpere' literally means to pluck ripe fruit, not aggressively grab. Watch how translators balance Horace's tender Epicurean urgency against the famous English idiom 'seize the day'."
    }
  ],
  "bible-genesis": [
    {
      ref: "1.1",
      title: "Bereshit — 'In the beginning' vs. 'When God began'",
      greekOrSource: "בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ",
      explainer: "Compare the majestic cadence of the King James Version ('In the beginning God created...') against Robert Alter's and Everett Fox's Hebraic syntax ('When God began to create...'), which preserves the ancient Hebrew's breathless subordinate clause."
    }
  ]
};

function clamp(val, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function parseEditionYear(yearStr) {
  const m = String(yearStr || "").match(/\d{4}/);
  return m ? parseInt(m[0], 10) : 1970;
}

export const RecommendationService = {
  /**
   * Compute reading-feel and pacing statistics for a single translation edition
   * across a set of aligned segments.
   */
  computeReadingFeel(editionId, segments = [], allEditionIds = []) {
    const lines = segments.map(s => s.translations?.[editionId] || "").filter(Boolean);
    if (!lines.length) {
      return {
        totalWords: 0,
        avgWordsPerSeg: 0,
        avgSentenceWords: 0,
        archaicPct: 0,
        relativeLengthPct: 0,
        paceLabel: "Standard"
      };
    }

    const joined = lines.join(" ").replace(/\s*\/\s*/g, " ");
    const tokens = tokenize(joined);
    const totalWords = tokens.length;
    const archaicCount = tokens.filter(t => ARCHAIC_WORDS.has(t)).length;
    const archaicPct = totalWords > 0 ? Math.round((archaicCount / totalWords) * 1000) / 10 : 0;

    const sentences = joined.split(/[.!?;]+/).map(s => s.trim()).filter(Boolean);
    const avgSentenceWords = sentences.length > 0 ? Math.round(totalWords / sentences.length) : totalWords;
    const avgWordsPerSeg = Math.round((totalWords / lines.length) * 10) / 10;

    // Compare total word count against average across all editions of this work
    let relativeLengthPct = 0;
    if (allEditionIds.length > 1) {
      const counts = allEditionIds
        .map(id => {
          const txt = segments.map(s => s.translations?.[id] || "").join(" ");
          return tokenize(txt).length;
        })
        .filter(c => c > 0);
      if (counts.length > 0) {
        const avgAll = counts.reduce((a, b) => a + b, 0) / counts.length;
        relativeLengthPct = avgAll > 0 ? Math.round(((totalWords - avgAll) / avgAll) * 100) : 0;
      }
    }

    let paceLabel = "Balanced pace";
    if (relativeLengthPct <= -10) paceLabel = "Brisk & concise";
    else if (relativeLengthPct >= 12) paceLabel = "Expansive & rich";

    return {
      totalWords,
      avgWordsPerSeg,
      avgSentenceWords,
      archaicPct,
      relativeLengthPct,
      paceLabel
    };
  },

  /**
   * Compute a 4-axis style profile (0–100) for any translation edition.
   * Works cleanly on both manifest entries (no segments needed) and full texts.
   */
  profileEdition(edition, text = null) {
    const yr = parseEditionYear(edition.year);
    const metaStr = `${edition.name || ""} ${edition.format || ""} ${edition.meter || ""} ${edition.highlights || ""}`.toLowerCase();

    // 1. Modernity (0 = Archaic/Historical, 100 = Crisp Contemporary)
    let modernity = 50;
    if (yr >= 2010) modernity = 92;
    else if (yr >= 1990) modernity = 82;
    else if (yr >= 1960) modernity = 68;
    else if (yr >= 1920) modernity = 52;
    else if (yr >= 1850) modernity = 32;
    else if (yr >= 1700) modernity = 22;
    else modernity = 15;

    if (/modern|contemporary|colloquial|street-smart|plain english|vivid|direct|lucid|fresh|readable/i.test(metaStr)) {
      modernity += 10;
    }
    if (/archaic|victorian|biblical|elizabethan|neoclassical|augustan|antique|king james/i.test(metaStr)) {
      modernity -= 22;
    }

    // Refine modernity with actual archaic diction if segments are loaded
    let readingFeel = null;
    if (text && Array.isArray(text.segments) && text.segments.length > 0) {
      const transIds = (text.sourceEditions || []).filter(e => e.type === "translation").map(e => e.id);
      readingFeel = this.computeReadingFeel(edition.id, text.segments, transIds);
      if (readingFeel.archaicPct >= 2) modernity -= Math.min(25, readingFeel.archaicPct * 6);
    }

    // 2. Poeticity (0 = Plain Prose, 100 = Formal / Musical Verse)
    let poeticity = 50;
    if (/prose/i.test(edition.format || "")) poeticity = 22;
    else if (/verse|poetry|hexameter|pentameter|couplet|terza|alexandrine|stanza|rhyme/i.test(metaStr)) poeticity = 84;
    if (/rhymed|heroic couplet|terza rima|alliterative|strict|musical|lyrical/i.test(metaStr)) poeticity += 10;
    if (/loose|free verse|conversational/i.test(metaStr)) poeticity -= 10;

    // 3. Fidelity (0 = Free Adaptation / Imitation, 100 = Strict Literal / Scholarly)
    let fidelity = 62;
    if (/literal|fidelity|faithful|loeb|syntactic|line-for-line|line-by-line|scholarly|close|exact|accurate|strict/i.test(metaStr)) {
      fidelity += 24;
    }
    if (/free|adaptation|paraphrase|imitation|street-smart|bold|reimagining|modernized|playful|kinetic/i.test(metaStr)) {
      fidelity -= 20;
    }

    // 4. Concision (0 = Expansive/Lush, 100 = Tight/Fast-Paced)
    let concision = 55;
    if (readingFeel) {
      concision = clamp(58 - readingFeel.relativeLengthPct * 1.4, 15, 96);
    } else {
      if (/spare|concise|brisk|pacy|tight|line-for-line|fast-paced|lean|direct/i.test(metaStr)) concision = 82;
      else if (/grand|ornate|expansive|stately|elaborate|victorian|couplet/i.test(metaStr)) concision = 38;
    }

    const isPublicDomain = yr > 0 && yr < 1929;
    const isVerse = !/prose/i.test(edition.format || "");

    return {
      modernity: clamp(modernity),
      poeticity: clamp(poeticity),
      fidelity: clamp(fidelity),
      concision: clamp(concision),
      yearNum: yr,
      isPublicDomain,
      isVerse,
      readingFeel
    };
  },

  /**
   * Assign "Best For..." reader badges across all translations of a work.
   * Returns Map<editionId, Array<{ badge: string, icon: string, reason: string }>>
   */
  computeBestForBadges(text) {
    const map = new Map();
    if (!text || !text.sourceEditions) return map;
    const transEds = text.sourceEditions.filter(e => e.type === "translation");
    if (transEds.length === 0) return map;

    const profiled = transEds.map(ed => ({ ed, p: this.profileEdition(ed, text) }));
    const addBadge = (edId, icon, badge, reason) => {
      if (!map.has(edId)) map.set(edId, []);
      const existing = map.get(edId);
      if (existing.length < 2 && !existing.some(b => b.badge === badge)) {
        existing.push({ icon, badge, reason });
      }
    };

    // 1. Best First-Time Read: high modernity + good concision + readability
    const firstTime = [...profiled].sort((a, b) =>
      (b.p.modernity * 0.55 + b.p.concision * 0.3 + b.p.fidelity * 0.15) -
      (a.p.modernity * 0.55 + a.p.concision * 0.3 + a.p.fidelity * 0.15)
    )[0];
    if (firstTime) {
      addBadge(firstTime.ed.id, "⚡", "Best First-Time Read", "Accessible, vivid modern diction with smooth pacing");
    }

    // 2. Best for Study / Close to Original: highest fidelity
    const forStudy = [...profiled].sort((a, b) =>
      (b.p.fidelity * 0.75 + (b.ed.name.toLowerCase().includes("loeb") ? 12 : 0)) -
      (a.p.fidelity * 0.75 + (a.ed.name.toLowerCase().includes("loeb") ? 12 : 0))
    ).find(x => x.ed.id !== firstTime?.ed.id) || profiled[0];
    if (forStudy) {
      addBadge(forStudy.ed.id, "🎓", "Best for Study", "Prioritizes close fidelity to original structure and phrasing");
    }

    // 3. Best for Reading Aloud / Poetic Craft: high poeticity + modern/performative energy
    const poetic = [...profiled]
      .filter(x => x.p.isVerse)
      .sort((a, b) =>
        (b.p.poeticity * 0.6 + b.p.modernity * 0.4) - (a.p.poeticity * 0.6 + a.p.modernity * 0.4)
      )
      .find(x => x.ed.id !== firstTime?.ed.id && x.ed.id !== forStudy?.ed.id);
    if (poetic) {
      addBadge(poetic.ed.id, "🔊", "Best Read Aloud", "Strong rhythmic cadence built for spoken performance");
    }

    // 4. Best Free Public-Domain Edition
    const freePd = [...profiled]
      .filter(x => x.p.isPublicDomain)
      .sort((a, b) => b.p.modernity - a.p.modernity)[0];
    if (freePd) {
      addBadge(freePd.ed.id, "📖", "Best Free Edition", `Public domain (${freePd.ed.year}) — free to read & download`);
    }

    return map;
  },

  /**
   * Compute user's Cross-Work Taste Profile from:
   * - Chosen Reading List editions (weight 3)
   * - Arena ELO winning editions (weight 1–2)
   */
  computeUserTasteProfile(manifest = []) {
    const readingList = StorageService.getReadingList();
    const arenaRatings = StorageService.getArenaRatings();

    const samples = [];

    // Collect Reading List picks
    for (const item of readingList) {
      const work = manifest.find(t => t.id === item.textId);
      const ed = work?.sourceEditions?.find(e => e.id === item.editionId);
      if (ed) {
        samples.push({ weight: 3, profile: this.profileEdition(ed), label: `${ed.name} (${work.title})` });
      }
    }

    // Collect Arena top winners (ELO > 1205)
    for (const [key, rating] of Object.entries(arenaRatings)) {
      if (rating.wins > 0 && rating.elo > 1205) {
        const [textId, edId] = key.split(":");
        const work = manifest.find(t => t.id === textId);
        const ed = work?.sourceEditions?.find(e => e.id === edId);
        if (ed) {
          samples.push({ weight: Math.min(2.5, 0.8 + rating.wins * 0.4), profile: this.profileEdition(ed), label: ed.name });
        }
      }
    }

    if (samples.length === 0) return null;

    let totalWeight = 0;
    const sum = { modernity: 0, poeticity: 0, fidelity: 0, concision: 0 };
    for (const s of samples) {
      totalWeight += s.weight;
      sum.modernity += s.profile.modernity * s.weight;
      sum.poeticity += s.profile.poeticity * s.weight;
      sum.fidelity += s.profile.fidelity * s.weight;
      sum.concision += s.profile.concision * s.weight;
    }

    const avg = {
      modernity: Math.round(sum.modernity / totalWeight),
      poeticity: Math.round(sum.poeticity / totalWeight),
      fidelity: Math.round(sum.fidelity / totalWeight),
      concision: Math.round(sum.concision / totalWeight),
      sampleCount: samples.length
    };

    // Generate human-readable taste archetype
    const traits = [];
    if (avg.modernity >= 68) traits.push("crisp modern diction");
    else if (avg.modernity <= 42) traits.push("classic historical cadence");
    else traits.push("timeless balanced prose/verse");

    if (avg.poeticity >= 65) traits.push("rhythmic verse");
    else if (avg.poeticity <= 40) traits.push("flowing prose");

    if (avg.fidelity >= 72) traits.push("close fidelity to the original");
    else if (avg.concision >= 65) traits.push("brisk, fast-paced reading");

    avg.summary = `You tend to favor ${traits.join(", ")}.`;
    return avg;
  },

  /**
   * Score how well an edition matches the user's Cross-Work Taste Profile (0–100%).
   */
  scoreTasteMatch(edition, tasteProfile, text = null) {
    if (!tasteProfile || !edition) return null;
    const p = this.profileEdition(edition, text);
    const dist =
      Math.abs(p.modernity - tasteProfile.modernity) * 0.35 +
      Math.abs(p.poeticity - tasteProfile.poeticity) * 0.25 +
      Math.abs(p.fidelity - tasteProfile.fidelity) * 0.20 +
      Math.abs(p.concision - tasteProfile.concision) * 0.20;
    return clamp(100 - dist * 1.15, 40, 99);
  },

  /**
   * Return curated Famous Cruxes for a work, or auto-detect the highest-variance
   * signature segment so every work in the 86-work corpus has a Crux Showcase.
   */
  getCruxesForText(text) {
    if (!text || !text.segments || text.segments.length === 0) return [];
    const curated = FAMOUS_CRUXES[text.id];
    if (curated && curated.length > 0) {
      return curated
        .map(c => {
          const seg = text.segments.find(s => s.ref === c.ref) || text.segments[0];
          return { ...c, segment: seg };
        })
        .filter(c => c.segment);
    }

    // Auto-select opening segment + highest lexical variance segment
    const firstSeg = text.segments[0];
    const cruxes = [
      {
        ref: firstSeg.ref,
        title: `Opening Voice (${firstSeg.ref})`,
        greekOrSource: firstSeg.source,
        explainer: `A translation's opening lines establish its rhythm, register, and readability. Compare how each translator introduces ${text.title} right from the start.`,
        segment: firstSeg
      }
    ];

    if (text.segments.length > 1) {
      let bestSeg = text.segments[1];
      let lowestSim = 2;
      for (const seg of text.segments.slice(1, 10)) {
        const vals = Object.values(seg.translations || {});
        if (vals.length >= 2) {
          const sim = DiffService.getSimilarityScore(vals[0], vals[1]);
          if (sim < lowestSim) {
            lowestSim = sim;
            bestSeg = seg;
          }
        }
      }
      cruxes.push({
        ref: bestSeg.ref,
        title: `High-Divergence Moment (${bestSeg.ref})`,
        greekOrSource: bestSeg.source,
        explainer: `Translators diverge sharply on this passage—making it one of the clearest ways to tell which translator's voice resonates with you.`,
        segment: bestSeg
      });
    }

    return cruxes;
  }
};
