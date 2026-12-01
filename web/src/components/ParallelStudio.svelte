<script lang="ts">
  import { onMount } from "svelte";
  import {
    getReadingList,
    saveChosenEdition,
    getUserNote,
    saveUserNote,
    speakPassage,
    stopSpeaking,
    copyText
  } from "../lib/clientStore";

  interface Edition {
    id: string;
    editionKey: string;
    type: string;
    name: string;
    year: string;
    yearNum: number;
    format: string;
    meter: string;
    highlights: string;
    isbn: string;
    copyrightStatus: string;
    modernity: number;
    poeticity: number;
    fidelity: number;
    concision: number;
  }

  interface SourceUnit {
    id: string;
    ref: string;
    lineNum: number;
    text: string;
    literalGloss: string;
    scansion: string;
    notes: string;
    orderIndex: number;
    vocab: { word: string; lemma: string; meaning: string; link?: string }[];
    variants: { reading: string; source: string; meaning: string; editorialNote?: string }[];
  }

  interface AlignLink {
    sourceStartIdx: number;
    sourceEndIdx: number;
    transStartIdx: number;
    transEndIdx: number;
    confidence: number;
    method: string;
  }

  interface Props {
    data: {
      work: { id: string; slug: string; title: string; originalTitle: string; language: string; bcp47: string; dir: string };
      author: { name: string } | null;
      sections: { id: string; slug: string; title: string }[];
      activeSection: { id: string; slug: string; title: string };
      editions: Edition[];
      sourceUnits: SourceUnit[];
      transByEdition: Record<string, { ref: string; unitIndex: number; text: string }[]>;
      linksByEdition: Record<string, AlignLink[]>;
      phrasesBySourceUnit: Record<string, { sourcePhrase: string; editionId: string; targetPhrase: string }[]>;
    };
    initialMode?: "parallel" | "interlinear" | "book";
    initialEditions?: string[];
  }

  let { data, initialMode = "parallel", initialEditions = [] }: Props = $props();

  const sourceEd = $derived(data.editions.find((e) => e.type === "source"));
  const transEds = $derived(data.editions.filter((e) => e.type === "translation"));

  let mode = $state<"parallel" | "interlinear" | "book">(initialMode);
  let activeTransIds = $state<string[]>(
    initialEditions.length > 0
      ? initialEditions.filter((id) => data.editions.some((e) => e.id === id && e.type === "translation"))
      : data.editions
          .filter((e) => e.type === "translation")
          .slice(0, 3)
          .map((e) => e.id)
  );
  let showGloss = $state(true);
  let hoveredPhraseKey = $state<string | null>(null);
  let selectedUnitIdx = $state<number | null>(null);
  let noteDraft = $state("");
  let chosenEdId = $state<string | null>(null);
  let toastMsg = $state<string | null>(null);
  let speakingEdId = $state<string | null>(null);

  onMount(() => {
    const picked = getReadingList().find((r) => r.workId === data.work.id);
    chosenEdId = picked?.editionId || null;
    return () => stopSpeaking();
  });

  function showToast(msg: string) {
    toastMsg = msg;
    setTimeout(() => {
      if (toastMsg === msg) toastMsg = null;
    }, 2600);
  }

  function toggleEdition(id: string) {
    if (activeTransIds.includes(id)) {
      if (activeTransIds.length > 1) {
        activeTransIds = activeTransIds.filter((x) => x !== id);
      }
    } else {
      activeTransIds = [...activeTransIds, id];
    }
  }

  function sortChronologically() {
    const byId = new Map(transEds.map((e) => [e.id, e]));
    activeTransIds = [...activeTransIds].sort((a, b) => (byId.get(a)?.yearNum || 9999) - (byId.get(b)?.yearNum || 9999));
    showToast("Sorted columns chronologically");
  }

  function pickEdition(ed: Edition) {
    saveChosenEdition({
      workId: data.work.id,
      workSlug: data.work.slug,
      workTitle: data.work.title,
      editionId: ed.id,
      editionName: ed.name,
      year: ed.year,
      isbn: ed.isbn,
      modernity: ed.modernity,
      poeticity: ed.poeticity,
      fidelity: ed.fidelity,
      concision: ed.concision
    });
    chosenEdId = ed.id;
    showToast(`Saved "${ed.name}" to My Reading List`);
  }

  function selectUnit(idx: number) {
    selectedUnitIdx = idx;
    const su = data.sourceUnits[idx];
    if (su) noteDraft = getUserNote(su.id);
  }

  function handleNoteInput(val: string) {
    noteDraft = val;
    if (selectedUnitIdx !== null) {
      saveUserNote(data.sourceUnits[selectedUnitIdx].id, val);
    }
  }

  /** Resolve aligned translation text + N:M span metadata for a given (sourceIdx, editionId). */
  function getAlignedCell(sourceIdx: number, editionId: string) {
    const links = data.linksByEdition[editionId] || [];
    const link = links.find((l) => sourceIdx >= l.sourceStartIdx && sourceIdx <= l.sourceEndIdx);
    if (!link) return null;
    const units = data.transByEdition[editionId] || [];
    const chunks = units
      .filter((u) => u.unitIndex >= link.transStartIdx && u.unitIndex <= link.transEndIdx)
      .map((u) => u.text);
    const sSpan = link.sourceEndIdx - link.sourceStartIdx + 1;
    const tSpan = link.transEndIdx - link.transStartIdx + 1;
    return {
      text: chunks.join(" "),
      isContinuation: sourceIdx > link.sourceStartIdx,
      spanLabel: `${sSpan}:${tSpan}`,
      isNM: sSpan !== tSpan,
      confidence: link.confidence,
      method: link.method
    };
  }

  function getPhraseTokens(text: string, sourceUnitId: string, editionId: string) {
    const phrases = (data.phrasesBySourceUnit[sourceUnitId] || []).filter((p) => p.editionId === editionId);
    if (!phrases.length) return [{ text, key: null as string | null }];
    const byTarget = new Map<string, string>();
    for (const p of phrases) {
      byTarget.set(p.targetPhrase.toLowerCase(), `${sourceUnitId}::${p.sourcePhrase.toLowerCase()}`);
    }
    const parts = text.split(/([a-zA-Z\u00C0-\u024F']+)/g);
    return parts.map((part) => {
      const k = byTarget.get(part.toLowerCase()) || null;
      return { text: part, key: k };
    });
  }

  async function copyShareMarkdown() {
    const su = data.sourceUnits[selectedUnitIdx ?? 0];
    if (!su) return;
    const lines = [`### ${data.work.title} (${su.ref}) — Translation Comparison`, `> *${su.text}*`, ""];
    for (const edId of activeTransIds) {
      const ed = transEds.find((e) => e.id === edId);
      const cell = getAlignedCell(su.orderIndex, edId);
      if (ed && cell) {
        lines.push(`**${ed.name}**`, `> ${cell.text}`, "");
      }
    }
    const ok = await copyText(lines.join("\n"));
    showToast(ok ? "Copied Reddit/Markdown comparison card!" : "Clipboard blocked");
  }

  function toggleAudio(edId: string) {
    if (speakingEdId === edId) {
      stopSpeaking();
      speakingEdId = null;
      return;
    }
    const txt = (data.transByEdition[edId] || []).slice(0, 8).map((u) => u.text).join(" ");
    if (speakPassage(txt)) {
      speakingEdId = edId;
    }
  }

  const colTemplate = $derived(
    `minmax(280px, 1.15fr) ${activeTransIds.map(() => "minmax(260px, 1fr)").join(" ")}`
  );

  const selectedUnit = $derived(selectedUnitIdx !== null ? data.sourceUnits[selectedUnitIdx] : null);
</script>

<div class="studio-bar">
  <div>
    <a href={`/works/${data.work.slug}`} class="btn btn-ghost btn-sm">&larr; Buyer's Guide</a>
    <strong style="font-family:var(--font-title); font-size:1.15rem; margin-left:0.5rem;">{data.work.title}</strong>
    <span style="color:var(--text-muted); font-size:0.88rem; margin-left:0.35rem;">({data.work.originalTitle})</span>
  </div>

  <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
    <button type="button" class={`btn btn-sm ${mode === "parallel" ? "btn-primary" : "btn-secondary"}`} onclick={() => (mode = "parallel")}>
      ⫼ Parallel (N:M)
    </button>
    <button type="button" class={`btn btn-sm ${mode === "interlinear" ? "btn-primary" : "btn-secondary"}`} onclick={() => (mode = "interlinear")}>
      ☰ Interlinear
    </button>
    <button type="button" class={`btn btn-sm ${mode === "book" ? "btn-primary" : "btn-secondary"}`} onclick={() => (mode = "book")}>
      📖 Book Page Feel
    </button>
    <button type="button" class={`btn btn-sm ${showGloss ? "btn-secondary active" : "btn-secondary"}`} onclick={() => (showGloss = !showGloss)}>
      Gloss: {showGloss ? "ON" : "OFF"}
    </button>
    <button type="button" class="btn btn-ghost btn-sm" onclick={sortChronologically}>⏳ By Year</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick={copyShareMarkdown}>🃏 Copy Card</button>
    <a href={`/matchmaker/${data.work.slug}`} class="btn btn-secondary btn-sm">🎯 60s Matchmaker</a>
  </div>
</div>

<!-- Section & Edition Selector Bar -->
<div style="display:flex; gap:0.75rem; flex-wrap:wrap; align-items:center; margin-bottom:0.85rem;">
  {#if data.sections.length > 1}
    {@const secIdx = data.sections.findIndex((s) => s.slug === data.activeSection.slug)}
    <div style="display:flex; align-items:center; gap:0.35rem; flex-wrap:wrap;">
      <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted);">📜 Passage:</span>
      {#if secIdx > 0}
        <a href={`/compare/${data.work.slug}?section=${encodeURIComponent(data.sections[secIdx - 1].slug)}&mode=${mode}`} class="btn btn-secondary btn-sm" title="Previous passage">‹</a>
      {/if}
      <select
        value={data.activeSection.slug}
        onchange={(e) => {
          const target = (e.currentTarget as HTMLSelectElement).value;
          window.location.href = `/compare/${data.work.slug}?section=${encodeURIComponent(target)}&mode=${mode}`;
        }}
        style="padding:0.35rem 0.65rem; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--bg-surface); max-width:340px;"
      >
        {#each data.sections as sec}
          <option value={sec.slug}>{sec.title}</option>
        {/each}
      </select>
      {#if secIdx < data.sections.length - 1}
        <a href={`/compare/${data.work.slug}?section=${encodeURIComponent(data.sections[secIdx + 1].slug)}&mode=${mode}`} class="btn btn-secondary btn-sm" title="Next passage">›</a>
      {/if}
      <span style="font-family:var(--font-mono); font-size:0.74rem; color:var(--text-muted);">{secIdx + 1}/{data.sections.length}</span>
    </div>
  {/if}

  <div style="display:flex; gap:0.35rem; flex-wrap:wrap; align-items:center;">
    <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted);">Translations:</span>
    {#each transEds as ed}
      <button
        type="button"
        class={`btn btn-sm ${activeTransIds.includes(ed.id) ? "btn-primary" : "btn-secondary"}`}
        onclick={() => toggleEdition(ed.id)}
      >
        {ed.name}
      </button>
    {/each}
  </div>
</div>

{#if mode === "parallel"}
  <div class="parallel-wrap">
    <div class="parallel-grid-head" style={`grid-template-columns: ${colTemplate};`}>
      <div class="parallel-cell source-col" style="font-family:var(--font-sans); font-size:0.85rem;">
        <strong>🏛️ {sourceEd?.name || `Original (${data.work.language})`}</strong>
        <div style="font-size:0.72rem; color:var(--text-muted);">{data.sourceUnits.length} canonical units</div>
      </div>
      {#each activeTransIds as edId}
        {@const ed = transEds.find((e) => e.id === edId)}
        {#if ed}
          <div class="parallel-cell" style="font-family:var(--font-sans); font-size:0.84rem; display:flex; justify-content:space-between; align-items:flex-start; gap:0.4rem;">
            <div>
              <strong>✒️ {ed.name}</strong>
              <div style="font-size:0.72rem; color:var(--text-muted);">
                {ed.format} • {ed.copyrightStatus === "public_domain" ? "Public Domain" : "Fair-Use Excerpt"}
              </div>
            </div>
            <button
              type="button"
              class={`btn btn-sm ${chosenEdId === ed.id ? "btn-primary" : "btn-secondary"}`}
              onclick={() => pickEdition(ed)}
            >
              {chosenEdId === ed.id ? "✓ Picked" : "☆ Pick"}
            </button>
          </div>
        {/if}
      {/each}
    </div>

    {#each data.sourceUnits as su, idx (su.id)}
      <div
        class={`parallel-grid-row ${selectedUnitIdx === idx ? "selected" : ""}`}
        style={`grid-template-columns: ${colTemplate};`}
        role="button"
        tabindex="0"
        onclick={() => selectUnit(idx)}
        onkeydown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectUnit(idx); } }}
      >
        <div class="parallel-cell source-col">
          <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem; font-family:var(--font-mono); font-size:0.7rem; color:var(--text-muted);">
            <span>{su.ref}</span>
            {#if su.notes}<span title="Scholarly note available">📜</span>{/if}
          </div>
          <div lang={data.work.bcp47} dir={data.work.dir} style="font-weight:600;">
            {#each su.text.split(/\s*\/\s*/) as line, li}
              {#if li > 0}<br />{/if}{line}
            {/each}
          </div>
          {#if showGloss && su.literalGloss}
            <div style="font-family:var(--font-sans); font-size:0.82rem; font-style:italic; color:var(--text-muted); margin-top:0.35rem; padding-top:0.3rem; border-top:1px dashed var(--border-subtle);">
              {su.literalGloss}
            </div>
          {/if}
        </div>

        {#each activeTransIds as edId}
          {@const cell = getAlignedCell(su.orderIndex, edId)}
          <div class="parallel-cell">
            {#if !cell}
              <span style="color:var(--text-muted); font-style:italic; font-size:0.9rem;">[Not aligned in this section]</span>
            {:else if cell.isContinuation}
              <span class="span-badge nm">↳ continues {cell.spanLabel} aligned span above</span>
            {:else}
              <div style="display:flex; justify-content:flex-end; margin-bottom:0.2rem;">
                {#if cell.isNM || cell.method === "vecalign"}
                  <span class={`span-badge ${cell.isNM ? "nm" : ""}`} title={`Aligned via ${cell.method} (confidence ${Math.round(cell.confidence * 100)}%)`}>
                    {cell.spanLabel} • {cell.method}
                  </span>
                {/if}
              </div>
              <div>
                {#each getPhraseTokens(cell.text, su.id, edId) as tok}
                  {#if tok.key}
                    <span
                      class={`phrase-token ${hoveredPhraseKey === tok.key ? "highlighted" : ""}`}
                      role="presentation"
                      onmouseenter={() => (hoveredPhraseKey = tok.key)}
                      onmouseleave={() => (hoveredPhraseKey = null)}
                    >{tok.text}</span>
                  {:else}
                    {tok.text}
                  {/if}
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/each}
  </div>

{:else if mode === "interlinear"}
  <div style="display:flex; flex-direction:column; gap:1rem; max-width:920px; margin:0 auto;">
    {#each data.sourceUnits as su, idx (su.id)}
      <article class="card">
        <div style="display:flex; justify-content:space-between; margin-bottom:0.5rem;">
          <span class="pill pill-gold">{su.ref}</span>
          <button type="button" class="btn btn-secondary btn-sm" onclick={() => selectUnit(idx)}>📜 Notes &amp; Vocab</button>
        </div>
        <div lang={data.work.bcp47} dir={data.work.dir} style="font-family:var(--font-cardo); font-size:1.25rem; font-weight:600; padding:0.75rem; background:var(--accent-surface); border-radius:var(--radius-sm); margin-bottom:0.75rem;">
          {su.text}
        </div>
        {#each activeTransIds as edId}
          {@const ed = transEds.find((e) => e.id === edId)}
          {@const cell = getAlignedCell(su.orderIndex, edId)}
          {#if ed && cell && !cell.isContinuation}
            <div style="padding:0.55rem 0; border-top:1px solid var(--border-subtle);">
              <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); text-transform:uppercase;">{ed.name}</div>
              <div style="font-family:var(--font-serif); font-size:1.15rem;">{cell.text}</div>
            </div>
          {/if}
        {/each}
      </article>
    {/each}
  </div>

{:else}
  <!-- Book-Page Continuous Preview ("Page Feel") -->
  <div class="book-spread">
    {#each activeTransIds.slice(0, 2) as edId}
      {@const ed = transEds.find((e) => e.id === edId)}
      {#if ed}
        {@const units = data.transByEdition[ed.id] || []}
        <article class="card" style="display:flex; flex-direction:column; gap:0.85rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
            <div>
              <strong style="font-family:var(--font-title); font-size:1.1rem;">{ed.name}</strong>
              <div style="font-size:0.78rem; color:var(--text-muted);">{ed.format} • Modernity {ed.modernity}/100 • Fidelity {ed.fidelity}/100</div>
            </div>
            <div style="display:flex; gap:0.4rem;">
              <button type="button" class="btn btn-secondary btn-sm" onclick={() => toggleAudio(ed.id)}>
                {speakingEdId === ed.id ? "⏹ Stop" : "🔊 Listen"}
              </button>
              <button type="button" class={`btn btn-sm ${chosenEdId === ed.id ? "btn-primary" : "btn-secondary"}`} onclick={() => pickEdition(ed)}>
                {chosenEdId === ed.id ? "✓ Chosen" : "☆ Pick to Read"}
              </button>
            </div>
          </div>

          <div class="book-sheet">
            {#if /prose/i.test(ed.format)}
              <p class="book-dropcap" style="text-align:justify;">
                {units.map((u) => u.text.replace(/\s*\/\s*/g, " ")).join(" ")}
              </p>
            {:else}
              {#each units as u, ui}
                <div class={ui === 0 ? "book-dropcap" : ""} style="margin-bottom:0.45rem;">
                  {#each u.text.split(/\s*\/\s*/) as l, li}{#if li > 0}<br />{/if}{l}{/each}
                </div>
              {/each}
            {/if}
          </div>
        </article>
      {/if}
    {/each}
  </div>
{/if}

<!-- Commentary & Personal Notes Side Panel -->
{#if selectedUnit}
  <aside class="card" style="position:fixed; top:76px; right:16px; bottom:16px; width:min(440px, 92vw); z-index:200; overflow-y:auto; box-shadow:var(--shadow-md); border-color:var(--border-strong);">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem; padding-bottom:0.5rem; border-bottom:1px solid var(--border-subtle);">
      <strong style="font-family:var(--font-title);">📜 {data.work.title} — {selectedUnit.ref}</strong>
      <button type="button" class="btn btn-ghost btn-sm" onclick={() => (selectedUnitIdx = null)}>✕</button>
    </div>

    <div style="display:flex; gap:0.4rem; margin-bottom:0.85rem;">
      <button type="button" class="btn btn-secondary btn-sm" disabled={selectedUnitIdx === 0} onclick={() => selectedUnitIdx !== null && selectUnit(selectedUnitIdx - 1)}>‹ Prev</button>
      <button type="button" class="btn btn-secondary btn-sm" disabled={selectedUnitIdx === data.sourceUnits.length - 1} onclick={() => selectedUnitIdx !== null && selectUnit(selectedUnitIdx + 1)}>Next ›</button>
    </div>

    <div lang={data.work.bcp47} dir={data.work.dir} style="font-family:var(--font-cardo); font-size:1.2rem; font-weight:600; margin-bottom:0.65rem;">
      {selectedUnit.text}
    </div>

    {#if selectedUnit.notes}
      <div style="font-size:0.88rem; color:var(--text-secondary); background:var(--bg-secondary); padding:0.75rem; border-radius:var(--radius-sm); margin-bottom:0.85rem;">
        <strong>Commentary:</strong> {selectedUnit.notes}
      </div>
    {/if}

    {#if selectedUnit.vocab.length > 0}
      <div style="margin-bottom:0.85rem;">
        <div style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.35rem;">Lexicon</div>
        {#each selectedUnit.vocab as v}
          <div style="padding:0.45rem 0.6rem; background:var(--bg-secondary); border-left:3px solid var(--accent-primary); border-radius:4px; margin-bottom:0.35rem; font-size:0.85rem;">
            <strong>{v.word}</strong> (<em>{v.lemma}</em>) — {v.meaning}
          </div>
        {/each}
      </div>
    {/if}

    <div>
      <label for="studio-note-area" style="font-size:0.72rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block; margin-bottom:0.3rem;">
        Personal Study Note (Auto-saved)
      </label>
      <textarea
        id="studio-note-area"
        value={noteDraft}
        oninput={(e) => handleNoteInput((e.currentTarget as HTMLTextAreaElement).value)}
        rows="4"
        style="width:100%; padding:0.55rem; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:var(--bg-primary);"
        placeholder="Jot observations on phrasing or rhythm..."
      ></textarea>
    </div>
  </aside>
{/if}

{#if toastMsg}
  <div style="position:fixed; bottom:20px; right:20px; z-index:300; background:var(--bg-surface); border:1px solid var(--border-strong); border-left:4px solid var(--accent-primary); padding:0.6rem 1rem; border-radius:var(--radius-sm); box-shadow:var(--shadow-md); font-size:0.86rem;">
    ✓ {toastMsg}
  </div>
{/if}
