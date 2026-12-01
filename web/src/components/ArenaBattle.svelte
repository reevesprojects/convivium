<script lang="ts">
  interface MatchupItem {
    workId: string;
    workSlug: string;
    workTitle: string;
    ref: string;
    source: string;
    edA: { id: string; name: string; year: string; text: string };
    edB: { id: string; name: string; year: string; text: string };
  }

  interface LeaderboardRow {
    rating: { elo: number; wins: number; losses: number; matches: number };
    edition: { id: string; name: string; year: string };
  }

  let { matchups, initialLeaderboard = [] }: { matchups: MatchupItem[]; initialLeaderboard?: LeaderboardRow[] } = $props();

  let index = $state(0);
  let votedSlot = $state<"A" | "B" | null>(null);
  let leaderboard = $state<LeaderboardRow[]>(initialLeaderboard);
  let submitting = $state(false);

  const current = $derived(matchups[index % Math.max(1, matchups.length)]);

  async function vote(slot: "A" | "B") {
    if (!current || submitting) return;
    submitting = true;
    votedSlot = slot;
    const winner = slot === "A" ? current.edA : current.edB;
    const loser = slot === "A" ? current.edB : current.edA;
    try {
      const res = await fetch("/api/arena/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workId: current.workId, winnerEditionId: winner.id, loserEditionId: loser.id })
      });
      if (res.ok) {
        const payload = await res.json();
        leaderboard = payload.leaderboard || leaderboard;
      }
    } finally {
      submitting = false;
    }
  }

  function nextMatchup() {
    votedSlot = null;
    index = (index + 1) % Math.max(1, matchups.length);
  }
</script>

{#if current}
  <div style="max-width:980px; margin:0 auto; display:flex; flex-direction:column; gap:1.25rem;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
      <div>
        <h1 style="font-family:var(--font-title); font-size:1.9rem;">⚔️ Global Translation Arena</h1>
        <p style="color:var(--text-secondary);">Blind pairwise matchups persisted to SQLite ELO leaderboards.</p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" onclick={nextMatchup}>🔀 New Matchup</button>
    </div>

    <div class="card" style="background:var(--bg-secondary); display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap;">
      <strong style="font-family:var(--font-title);">{current.workTitle}</strong>
      <span class="pill pill-gold">{current.ref}</span>
      <span style="font-family:var(--font-cardo); font-style:italic; color:var(--text-secondary);">{current.source}</span>
    </div>

    <div class="book-spread">
      <article class="card" style={`display:flex; flex-direction:column; gap:0.85rem; ${votedSlot === "A" ? "border:2px solid var(--color-gold);" : ""}`}>
        <span class="pill">{votedSlot ? `${current.edA.name} (${current.edA.year})` : "Translation A"}</span>
        <blockquote style="font-family:var(--font-serif); font-size:1.22rem; line-height:1.65; border-left:3px solid var(--border-strong); padding-left:0.85rem; flex:1;">
          {current.edA.text}
        </blockquote>
        {#if !votedSlot}
          <button type="button" class="btn btn-primary" disabled={submitting} onclick={() => vote("A")}>👑 Choose Translation A</button>
        {:else}
          <span class="pill pill-gold">{votedSlot === "A" ? "✓ Your Winner" : "Runner-up"}</span>
        {/if}
      </article>

      <article class="card" style={`display:flex; flex-direction:column; gap:0.85rem; ${votedSlot === "B" ? "border:2px solid var(--color-gold);" : ""}`}>
        <span class="pill">{votedSlot ? `${current.edB.name} (${current.edB.year})` : "Translation B"}</span>
        <blockquote style="font-family:var(--font-serif); font-size:1.22rem; line-height:1.65; border-left:3px solid var(--border-strong); padding-left:0.85rem; flex:1;">
          {current.edB.text}
        </blockquote>
        {#if !votedSlot}
          <button type="button" class="btn btn-primary" disabled={submitting} onclick={() => vote("B")}>👑 Choose Translation B</button>
        {:else}
          <span class="pill pill-gold">{votedSlot === "B" ? "✓ Your Winner" : "Runner-up"}</span>
        {/if}
      </article>
    </div>

    {#if votedSlot}
      <div class="card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; background:var(--accent-surface);">
        <strong>ELO updated in SQLite!</strong>
        <div style="display:flex; gap:0.5rem;">
          <a href={`/compare/${current.workSlug}?mode=book&editions=${encodeURIComponent(`${current.edA.id},${current.edB.id}`)}`} class="btn btn-secondary btn-sm">📖 Compare in Book Preview</a>
          <button type="button" class="btn btn-primary btn-sm" onclick={nextMatchup}>⚔️ Next Match &raquo;</button>
        </div>
      </div>
    {/if}

    <div class="card">
      <h2 style="font-family:var(--font-title); font-size:1.25rem; margin-bottom:0.75rem;">🏆 Community ELO Leaderboard</h2>
      {#if leaderboard.length === 0}
        <p style="color:var(--text-muted); font-style:italic;">Vote on any matchup above to record the first community ELO ranking.</p>
      {:else}
        <div style="display:flex; flex-direction:column; gap:0.45rem;">
          {#each leaderboard as row, i}
            <div style="display:flex; justify-content:space-between; align-items:center; padding:0.55rem 0.8rem; background:var(--bg-secondary); border-radius:var(--radius-sm);">
              <span><strong>#{i + 1}</strong> {row.edition.name} <span style="color:var(--text-muted); font-size:0.8rem;">({row.edition.year})</span></span>
              <span style="font-family:var(--font-mono); font-size:0.85rem;"><strong>{row.rating.elo}</strong> ({row.rating.wins}W / {row.rating.losses}L)</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}
