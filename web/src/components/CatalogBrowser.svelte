<script lang="ts">
  import { onMount } from "svelte";
  import { getReadingList, type ReadingListEntry } from "../lib/clientStore";

  interface WorkSummary {
    id: string;
    slug: string;
    title: string;
    originalTitle: string;
    authorName: string;
    language: string;
    dateDisplay: string;
    yearSort: number;
    format: string;
    genre: string;
    description: string;
    shard: string;
    hasFullText: number;
    translationCount: number;
  }

  let { works }: { works: WorkSummary[] } = $props();

  let query = $state("");
  let language = $state("all");
  let collection = $state("all");
  let chosenByWork = $state<Record<string, ReadingListEntry>>({});

  onMount(() => {
    const list = getReadingList();
    chosenByWork = Object.fromEntries(list.map((r) => [r.workId, r]));
  });

  const languages = $derived(Array.from(new Set(works.map((w) => w.language))).sort());

  const filtered = $derived(
    works.filter((w) => {
      if (collection === "full" && !w.hasFullText) return false;
      if (collection === "epic" && !/epic/i.test(`${w.genre} ${w.format}`)) return false;
      if (collection === "drama" && !/tragedy|drama|comedy/i.test(`${w.genre} ${w.format}`)) return false;
      if (collection === "philosophy" && !/philosophy|stoic|dialogue|treatise|ethics/i.test(`${w.genre} ${w.description}`)) return false;
      if (collection === "nearEastern" && w.shard !== "nearEastern") return false;
      if (collection === "modern" && w.shard !== "modern") return false;
      if (language !== "all" && w.language !== language) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${w.title} ${w.originalTitle} ${w.authorName} ${w.language} ${w.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
  );
</script>

<div style="display:flex; flex-direction:column; gap:1rem;">
  <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
    {#each [
      ["all", "🌐 All Works"],
      ["full", "⚡ Auto-Aligned Full Books"],
      ["epic", "⚔️ Epic Poetry"],
      ["drama", "🎭 Drama"],
      ["philosophy", "🦉 Philosophy"],
      ["nearEastern", "📜 Near Eastern & Asian"],
      ["modern", "🖋️ Modern Classics"]
    ] as [id, label]}
      <button
        type="button"
        class={`btn btn-sm ${collection === id ? "btn-primary" : "btn-secondary"}`}
        onclick={() => (collection = id)}
      >
        {label}
      </button>
    {/each}
  </div>

  <div class="card" style="display:flex; gap:0.75rem; flex-wrap:wrap; align-items:center; padding:0.85rem 1rem;">
    <input
      type="search"
      placeholder="Filter 86 works by title, author, language, or keyword..."
      bind:value={query}
      style="flex:1 1 260px; padding:0.45rem 0.75rem; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--bg-primary);"
    />
    <select
      bind:value={language}
      style="padding:0.45rem 0.75rem; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--bg-secondary);"
    >
      <option value="all">All Languages ({languages.length})</option>
      {#each languages as lang}
        <option value={lang}>{lang}</option>
      {/each}
    </select>
    <span style="font-size:0.82rem; color:var(--text-muted);">
      Showing <strong>{filtered.length}</strong> of {works.length}
    </span>
  </div>

  <div class="grid-cards">
    {#each filtered as w (w.id)}
      <article class="card" style="display:flex; flex-direction:column; gap:0.65rem;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
          <div>
            <h3 style="font-family:var(--font-title); font-size:1.18rem;">
              <a href={`/works/${w.slug}`}>{w.title}</a>
            </h3>
            <div style="font-family:var(--font-serif); font-style:italic; color:var(--text-secondary);">
              {w.originalTitle} — {w.authorName}
            </div>
          </div>
          <span class="pill pill-accent">{w.language}</span>
        </div>

        <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
          <span class="pill pill-gold">{w.dateDisplay}</span>
          <span class="pill">{w.translationCount} Translations</span>
          {#if w.hasFullText}
            <span class="pill pill-green">Full Book N:M Aligned</span>
          {/if}
          {#if chosenByWork[w.id]}
            <span class="pill pill-gold">✓ Picked: {chosenByWork[w.id].editionName.split(" (")[0]}</span>
          {/if}
        </div>

        <p style="font-size:0.88rem; color:var(--text-secondary); flex:1;">
          {w.description.slice(0, 155)}{w.description.length > 155 ? "…" : ""}
        </p>

        <div style="display:flex; gap:0.45rem; flex-wrap:wrap; padding-top:0.5rem; border-top:1px solid var(--border-subtle);">
          <a href={`/compare/${w.slug}`} class="btn btn-primary btn-sm">⚡ Studio</a>
          <a href={`/works/${w.slug}`} class="btn btn-secondary btn-sm">📊 Buyer's Guide</a>
          {#if w.translationCount >= 3}
            <a href={`/matchmaker/${w.slug}`} class="btn btn-ghost btn-sm">🎯 Quiz</a>
          {/if}
        </div>
      </article>
    {/each}
  </div>
</div>
