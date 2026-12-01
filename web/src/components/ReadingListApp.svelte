<script lang="ts">
  import { onMount } from "svelte";
  import {
    getReadingList,
    updateReadingStatus,
    removeFromReadingList,
    computeTasteProfile,
    type ReadingListEntry
  } from "../lib/clientStore";

  let list = $state<ReadingListEntry[]>([]);
  onMount(() => {
    list = getReadingList();
  });

  const taste = $derived(computeTasteProfile(list));
</script>

<div style="max-width:960px; margin:0 auto; display:flex; flex-direction:column; gap:1.5rem;">
  <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
    <div>
      <h1 style="font-family:var(--font-title); font-size:1.9rem;">📖 My Reading List &amp; Taste Profile</h1>
      <p style="color:var(--text-secondary);">Track the exact editions you've chosen across Convivium.</p>
    </div>
    <a href="/matchmaker" class="btn btn-primary btn-sm">🎯 Take a Matchmaker Quiz</a>
  </div>

  {#if taste}
    <div class="card" style="background:linear-gradient(135deg, var(--accent-surface), var(--bg-surface)); border-color:var(--border-strong);">
      <h2 style="font-family:var(--font-title); font-size:1.25rem; margin-bottom:0.35rem;">✨ Your Translation Taste Profile</h2>
      <p style="font-style:italic; margin-bottom:0.85rem;">"{taste.summary}"</p>
      <div class="spectrum-row">
        <div class="spectrum-item"><span>Modernity</span><div class="bar-track"><div class="bar-fill" style={`width:${taste.modernity}%`}></div></div><strong>{taste.modernity}</strong></div>
        <div class="spectrum-item"><span>Rhythm</span><div class="bar-track"><div class="bar-fill" style={`width:${taste.poeticity}%`}></div></div><strong>{taste.poeticity}</strong></div>
        <div class="spectrum-item"><span>Fidelity</span><div class="bar-track"><div class="bar-fill" style={`width:${taste.fidelity}%`}></div></div><strong>{taste.fidelity}</strong></div>
        <div class="spectrum-item"><span>Concision</span><div class="bar-track"><div class="bar-fill" style={`width:${taste.concision}%`}></div></div><strong>{taste.concision}</strong></div>
      </div>
    </div>
  {/if}

  {#if list.length === 0}
    <div class="card" style="text-align:center; padding:2.5rem; color:var(--text-muted);">
      <p style="margin-bottom:1rem;">You haven't picked any translations yet. Click <strong>"☆ Pick"</strong> in any work's Studio or finish a 60-second Matchmaker quiz.</p>
      <a href="/matchmaker/homer-odyssey" class="btn btn-primary">🎯 Try Homer's Odyssey Matchmaker</a>
    </div>
  {:else}
    <div class="grid-cards">
      {#each list as item (item.workId)}
        <article class="card" style="display:flex; flex-direction:column; gap:0.65rem;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
            <div>
              <h3 style="font-family:var(--font-title);">{item.workTitle}</h3>
              <div style="font-size:0.9rem; color:var(--accent-primary); font-weight:600;">✒️ {item.editionName}</div>
            </div>
            <select
              value={item.status}
              onchange={(e) => (list = updateReadingStatus(item.workId, (e.currentTarget as HTMLSelectElement).value as "want" | "reading" | "finished"))}
              style="padding:0.25rem 0.45rem; border:1px solid var(--border-strong); border-radius:4px; background:var(--bg-secondary); font-size:0.78rem;"
            >
              <option value="want">📌 Want to Read</option>
              <option value="reading">📖 Reading</option>
              <option value="finished">✅ Finished</option>
            </select>
          </div>
          {#if item.isbn}
            <div style="font-family:var(--font-mono); font-size:0.74rem; color:var(--text-muted);">ISBN: {item.isbn}</div>
          {/if}
          <div style="display:flex; gap:0.45rem; margin-top:auto; padding-top:0.5rem; border-top:1px solid var(--border-subtle);">
            <a href={`/compare/${item.workSlug}?mode=book&editions=${encodeURIComponent(item.editionId)}`} class="btn btn-primary btn-sm">📖 Preview</a>
            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--accent-danger);" onclick={() => (list = removeFromReadingList(item.workId))}>✕ Remove</button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>
