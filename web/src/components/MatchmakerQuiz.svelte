<script lang="ts">
  import { saveChosenEdition, speakPassage, stopSpeaking } from "../lib/clientStore";

  interface Edition {
    id: string;
    name: string;
    year: string;
    yearNum: number;
    format: string;
    highlights: string;
    isbn: string;
    copyrightStatus: string;
    modernity: number;
    poeticity: number;
    fidelity: number;
    concision: number;
  }

  interface Props {
    work: { id: string; slug: string; title: string; originalTitle: string };
    editions: Edition[];
    sourceUnits: { ref: string; text: string; orderIndex: number }[];
    transByEdition: Record<string, { unitIndex: number; text: string }[]>;
    linksByEdition: Record<string, { sourceStartIdx: number; sourceEndIdx: number; transStartIdx: number; transEndIdx: number }[]>;
  }

  let { work, editions, sourceUnits, transByEdition, linksByEdition }: Props = $props();

  let stage = $state<"setup" | "quiz" | "results">("setup");
  let prefFormat = $state<"any" | "verse" | "prose">("any");
  let prefEra = $state<"any" | "modern" | "pd">("any");
  let rounds = $state<{ ref: string; source: string; options: { ed: Edition; text: string }[] }[]>([]);
  let roundIdx = $state(0);
  let picks = $state<Edition[]>([]);
  let saved = $state(false);

  function getTextFor(sourceIdx: number, edId: string): string {
    const lk = (linksByEdition[edId] || []).find((l) => sourceIdx >= l.sourceStartIdx && sourceIdx <= l.sourceEndIdx);
    if (!lk) return "";
    return (transByEdition[edId] || [])
      .filter((u) => u.unitIndex >= lk.transStartIdx && u.unitIndex <= lk.transEndIdx)
      .map((u) => u.text)
      .join(" ");
  }

  function startQuiz() {
    let pool = editions.filter((ed) => {
      const isProse = /prose/i.test(ed.format);
      if (prefFormat === "verse" && isProse) return false;
      if (prefFormat === "prose" && !isProse) return false;
      if (prefEra === "modern" && ed.yearNum < 1950) return false;
      if (prefEra === "pd" && ed.copyrightStatus !== "public_domain") return false;
      return true;
    });
    if (pool.length < 2) pool = editions;

    const maxRounds = Math.min(5, sourceUnits.length);
    const built = [];
    for (let i = 0; i < maxRounds; i++) {
      const su = sourceUnits[i];
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      const opts = shuffled
        .map((ed) => ({ ed, text: getTextFor(su.orderIndex, ed.id) }))
        .filter((o) => o.text.length > 0)
        .slice(0, 4);
      if (opts.length >= 2) built.push({ ref: su.ref, source: su.text, options: opts });
    }
    rounds = built;
    roundIdx = 0;
    picks = [];
    saved = false;
    stage = "quiz";
  }

  async function choose(ed: Edition) {
    stopSpeaking();
    picks = [...picks, ed];
    // Quietly record global ELO vote against other options in this round
    const current = rounds[roundIdx];
    for (const o of current.options) {
      if (o.ed.id !== ed.id) {
        fetch("/api/arena/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workId: work.id, winnerEditionId: ed.id, loserEditionId: o.ed.id })
        }).catch(() => {});
      }
    }
    if (roundIdx + 1 < rounds.length) roundIdx++;
    else stage = "results";
  }

  const ranked = $derived.by(() => {
    if (!picks.length) return [];
    const avg = {
      m: picks.reduce((s, e) => s + e.modernity, 0) / picks.length,
      p: picks.reduce((s, e) => s + e.poeticity, 0) / picks.length,
      f: picks.reduce((s, e) => s + e.fidelity, 0) / picks.length,
      c: picks.reduce((s, e) => s + e.concision, 0) / picks.length
    };
    return editions
      .map((ed) => {
        const wins = picks.filter((x) => x.id === ed.id).length;
        const dist = Math.abs(ed.modernity - avg.m) * 0.35 + Math.abs(ed.poeticity - avg.p) * 0.25 + Math.abs(ed.fidelity - avg.f) * 0.2 + Math.abs(ed.concision - avg.c) * 0.2;
        const fit = Math.min(99, Math.max(50, Math.round(100 - dist + wins * 12)));
        return { ed, wins, fit };
      })
      .sort((a, b) => b.wins - a.wins || b.fit - a.fit);
  });
</script>

{#if stage === "setup"}
  <div class="card" style="max-width:780px; margin:0 auto; padding:1.75rem;">
    <h1 style="font-family:var(--font-title); font-size:1.9rem; margin-bottom:0.35rem;">🎯 Find My Translation: {work.title}</h1>
    <p style="color:var(--text-secondary); margin-bottom:1.5rem;">
      Compare up to 5 blind passages from <em>{work.originalTitle}</em> and discover which translator's voice you'll love reading cover-to-cover.
    </p>

    <div style="display:flex; gap:1.5rem; flex-wrap:wrap; margin-bottom:1.5rem;">
      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.35rem;">Form</div>
        <div style="display:flex; gap:0.35rem;">
          {#each [["any", "Either"], ["verse", "Verse"], ["prose", "Prose"]] as [v, l]}
            <button type="button" class={`btn btn-sm ${prefFormat === v ? "btn-primary" : "btn-secondary"}`} onclick={() => (prefFormat = v as "any" | "verse" | "prose")}>{l}</button>
          {/each}
        </div>
      </div>

      <div>
        <div style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.35rem;">Era</div>
        <div style="display:flex; gap:0.35rem;">
          {#each [["any", "All Eras"], ["modern", "Modern (1950+)"], ["pd", "Free Public Domain"]] as [v, l]}
            <button type="button" class={`btn btn-sm ${prefEra === v ? "btn-primary" : "btn-secondary"}`} onclick={() => (prefEra = v as "any" | "modern" | "pd")}>{l}</button>
          {/each}
        </div>
      </div>
    </div>

    <button type="button" class="btn btn-primary" onclick={startQuiz}>🚀 Start 60-Second Blind Quiz &raquo;</button>
  </div>

{:else if stage === "quiz" && rounds[roundIdx]}
  {@const r = rounds[roundIdx]}
  <div style="max-width:960px; margin:0 auto; display:flex; flex-direction:column; gap:1rem;">
    <div style="display:flex; justify-content:space-between; font-size:0.86rem; color:var(--text-secondary);">
      <strong>Round {roundIdx + 1} of {rounds.length} • {r.ref}</strong>
      <span>Translators stay anonymous until the final reveal</span>
    </div>

    <div class="card" style="background:var(--accent-surface); font-family:var(--font-cardo); font-size:1.1rem;">
      {r.source}
    </div>

    <div class="grid-cards">
      {#each r.options as opt, oi}
        {@const label = ["A", "B", "C", "D"][oi]}
        <article class="card" style="display:flex; flex-direction:column; gap:0.85rem;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="pill">Option {label}</span>
            <button type="button" class="btn btn-ghost btn-sm" onclick={() => speakPassage(opt.text)}>🔊 Listen</button>
          </div>
          <blockquote style="font-family:var(--font-serif); font-size:1.22rem; line-height:1.65; border-left:3px solid var(--border-strong); padding-left:0.85rem; flex:1;">
            {opt.text}
          </blockquote>
          <button type="button" class="btn btn-primary" onclick={() => choose(opt.ed)}>✓ I Prefer Option {label}</button>
        </article>
      {/each}
    </div>
  </div>

{:else if ranked.length > 0}
  {@const top = ranked[0]}
  {@const runner = ranked[1]}
  <div class="card" style="max-width:780px; margin:0 auto; padding:2rem; border:2px solid var(--color-gold);">
    <span class="pill pill-gold" style="margin-bottom:0.65rem;">🏆 Your #1 Translation Match ({top.fit}% Fit)</span>
    <h1 style="font-family:var(--font-title); font-size:2rem; margin-bottom:0.35rem;">{top.ed.name}</h1>
    <p style="color:var(--text-secondary); margin-bottom:1.25rem;">{top.ed.highlights || `${top.ed.format} (${top.ed.year})`}</p>

    <div style="display:flex; gap:0.65rem; flex-wrap:wrap; margin-bottom:1.25rem;">
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => {
          saveChosenEdition({
            workId: work.id,
            workSlug: work.slug,
            workTitle: work.title,
            editionId: top.ed.id,
            editionName: top.ed.name,
            year: top.ed.year,
            isbn: top.ed.isbn,
            modernity: top.ed.modernity,
            poeticity: top.ed.poeticity,
            fidelity: top.ed.fidelity,
            concision: top.ed.concision
          });
          saved = true;
        }}
      >
        {saved ? "✓ Saved to My Reading List" : "☆ Save as My Chosen Edition"}
      </button>
      <a href={`/compare/${work.slug}?mode=book&editions=${encodeURIComponent([top.ed.id, runner?.ed.id].filter(Boolean).join(","))}`} class="btn btn-secondary">
        📖 Compare #1 vs #2 in Book Preview
      </a>
      <button type="button" class="btn btn-ghost" onclick={() => (stage = "setup")}>🔄 Retake</button>
    </div>

    {#if runner}
      <div style="padding-top:1rem; border-top:1px solid var(--border-subtle); font-size:0.9rem; color:var(--text-secondary);">
        <strong>🥈 Runner-Up ({runner.fit}% Fit):</strong> {runner.ed.name} — {runner.ed.highlights || runner.ed.format}
      </div>
    {/if}
  </div>
{/if}
