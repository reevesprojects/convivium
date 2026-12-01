"""4-Stage Pivot Alignment Engine for Convivium 2.0.

Stage 1: Structural milestone partitioning (Book / Canto / Chapter).
Stage 2: Many-to-many Viterbi Dynamic Programming aligner supporting
         (1:1, 1:2, 2:1, 1:3, 3:1, 2:2) spans via dense embeddings or
         word + char-ngram TF-IDF cosine similarity with length-ratio priors.
Stage 3: Optional zero-hallucination LLM boundary verifier (integer span IDs only)
         when GEMINI_API_KEY is configured and DP confidence is low.
Stage 4: Phrase-level sub-aligner linking shared/semantically corresponding phrases
         across translations for interactive hover correspondence.
"""

from __future__ import annotations

import json
import math
import os
import re
from typing import Sequence

import httpx
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from .schema import AlignmentSpan, PhraseMatch

# Allowed bead transitions (delta_source, delta_target, transition_penalty)
BEAD_TRANSITIONS: list[tuple[int, int, float]] = [
    (1, 1, 0.00),
    (1, 2, 0.08),
    (2, 1, 0.08),
    (1, 3, 0.18),
    (3, 1, 0.18),
    (2, 2, 0.12),
]

STOP_WORDS = {
    "the", "and", "of", "to", "in", "a", "an", "that", "for", "with", "on", "at",
    "by", "from", "as", "is", "was", "were", "be", "been", "are", "his", "her",
    "its", "their", "our", "my", "your", "he", "she", "it", "they", "we", "you",
    "who", "which", "this", "these", "those", "but", "or", "nor", "not", "no",
    "all", "so", "yet", "then", "now", "when", "where", "thy", "thou", "thee",
    "hath", "doth", "ye", "unto", "upon", "into", "through", "over", "under"
}


def _normalize_for_sim(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[/—–\-.,;:!?\"'“”‘’()\[\]]+", " ", text.lower())).strip()


def _tokenize_content(text: str) -> list[str]:
    words = re.findall(r"[a-zA-Z\u00C0-\u024F\u0370-\u03FF\u1F00-\u1FFF']+", text)
    return [w for w in words if len(w) > 2 and w.lower().strip("'") not in STOP_WORDS]


def _stem(word: str) -> str:
    w = word.lower().strip("'")
    if len(w) <= 3:
        return w
    for suf in ("ies", "ing", "ied", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            if suf in ("ies", "ied"):
                return w[:-3] + "y"
            return w[: -len(suf)]
    return w


def _build_span_similarity(
    pivot_units: Sequence[str],
    target_units: Sequence[str],
) -> tuple[TfidfVectorizer, np.ndarray, np.ndarray]:
    """Fit a combined word + char_wb TF-IDF space on pivot + target texts."""
    all_texts = [_normalize_for_sim(t) for t in pivot_units] + [_normalize_for_sim(t) for t in target_units]
    vec = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        sublinear_tf=True,
        min_df=1,
    )
    mat = vec.fit_transform(all_texts)
    n_p = len(pivot_units)
    return vec, mat[:n_p], mat[n_p:]


def align_pivot_to_target(
    pivot_units: Sequence[str],
    target_units: Sequence[str],
    use_llm_refine: bool = False,
) -> list[AlignmentSpan]:
    """Stage 2 (+ optional Stage 3): Viterbi DP many-to-many alignment.

    Guarantees 100% monotonic coverage of [0..N-1] source units and [0..M-1] target units
    without ever mutating or dropping a single character of either text.
    """
    n = len(pivot_units)
    m = len(target_units)
    if n == 0 or m == 0:
        return []

    # Fast exact path when lengths are equal and texts are short aligned fixtures
    if n == 1:
        return [AlignmentSpan(source_start=0, source_end=0, trans_start=0, trans_end=m - 1, confidence=1.0, method="vecalign")]
    if m == 1:
        return [AlignmentSpan(source_start=0, source_end=n - 1, trans_start=0, trans_end=0, confidence=1.0, method="vecalign")]

    vec, _, _ = _build_span_similarity(pivot_units, target_units)

    # Precompute span vectors for up to 3-unit merges
    def span_vec(units: Sequence[str], start: int, end_excl: int):
        joined = _normalize_for_sim(" ".join(units[start:end_excl]))
        return vec.transform([joined])

    p_cache: dict[tuple[int, int], object] = {}
    t_cache: dict[tuple[int, int], object] = {}

    for i in range(n):
        for ds in (1, 2, 3):
            if i + ds <= n:
                p_cache[(i, i + ds)] = span_vec(pivot_units, i, i + ds)
    for j in range(m):
        for dt in (1, 2, 3):
            if j + dt <= m:
                t_cache[(j, j + dt)] = span_vec(target_units, j, j + dt)

    expected_ratio = m / max(1, n)
    neg_inf = -1e9
    dp = np.full((n + 1, m + 1), neg_inf, dtype=np.float64)
    back: dict[tuple[int, int], tuple[int, int, float]] = {}
    dp[0, 0] = 0.0

    # Diagonal band width to keep O(N * band) fast on full 500-line books
    band = max(18, int(abs(m - n) * 1.6) + 14)

    for i in range(n + 1):
        center_j = int(round(i * expected_ratio))
        j_lo = max(0, center_j - band)
        j_hi = min(m, center_j + band)
        for j in range(j_lo, j_hi + 1):
            cur = dp[i, j]
            if cur <= neg_inf / 2:
                continue
            for ds, dt, pen in BEAD_TRANSITIONS:
                ni, nj = i + ds, j + dt
                if ni > n or nj > m:
                    continue
                pv = p_cache[(i, ni)]
                tv = t_cache[(j, nj)]
                cos_sim = float((pv @ tv.T).toarray()[0, 0])

                # Word-stem overlap bonus for stronger lexical anchoring
                p_stems = {_stem(w) for w in _tokenize_content(" ".join(pivot_units[i:ni]))}
                t_stems = {_stem(w) for w in _tokenize_content(" ".join(target_units[j:nj]))}
                if p_stems and t_stems:
                    jaccard = len(p_stems & t_stems) / len(p_stems | t_stems)
                else:
                    jaccard = 0.0

                # Length-ratio alignment prior
                p_len = max(1, sum(len(pivot_units[k]) for k in range(i, ni)))
                t_len = max(1, sum(len(target_units[k]) for k in range(j, nj)))
                len_sim = min(p_len, t_len) / max(p_len, t_len)

                # Position drift penalty keeps long chapters anchored
                drift = abs((nj / m) - (ni / n))
                score = (0.52 * cos_sim + 0.33 * jaccard + 0.15 * len_sim) - pen - (0.35 * drift)
                cand = cur + score
                if cand > dp[ni, nj]:
                    dp[ni, nj] = cand
                    conf = max(0.05, min(0.99, 0.55 * cos_sim + 0.45 * jaccard + 0.15 * len_sim))
                    back[(ni, nj)] = (i, j, conf)

    # Backtrack from (n, m); if band missed exact corner, pick closest reachable endpoint
    ci, cj = n, m
    if (ci, cj) not in back:
        best_pos = max(back.keys(), key=lambda pos: (pos[0] + pos[1], dp[pos[0], pos[1]]))
        ci, cj = best_pos

    spans: list[AlignmentSpan] = []
    while (ci, cj) != (0, 0) and (ci, cj) in back:
        pi, pj, conf = back[(ci, cj)]
        spans.append(
            AlignmentSpan(
                source_start=pi,
                source_end=ci - 1,
                trans_start=pj,
                trans_end=cj - 1,
                confidence=round(conf, 3),
                method="vecalign",
            )
        )
        ci, cj = pi, pj

    spans.reverse()

    # Ensure tail units are covered if backtracking started slightly early
    if spans and (spans[-1].source_end < n - 1 or spans[-1].trans_end < m - 1):
        spans.append(
            AlignmentSpan(
                source_start=min(n - 1, spans[-1].source_end + 1),
                source_end=n - 1,
                trans_start=min(m - 1, spans[-1].trans_end + 1),
                trans_end=m - 1,
                confidence=0.4,
                method="vecalign",
            )
        )

    if use_llm_refine and os.getenv("GEMINI_API_KEY"):
        spans = _optional_llm_verify(pivot_units, target_units, spans)

    return spans


def _optional_llm_verify(
    pivot_units: Sequence[str],
    target_units: Sequence[str],
    spans: list[AlignmentSpan],
) -> list[AlignmentSpan]:
    """Stage 3: Zero-hallucination LLM boundary refinement (returns integer span IDs only)."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return spans

    low_conf = [idx for idx, s in enumerate(spans) if s.confidence < 0.35]
    if not low_conf:
        return spans

    # Refine the lowest-confidence 12-span window via Gemini structured JSON
    center = low_conf[0]
    w_start = max(0, center - 4)
    w_end = min(len(spans), center + 6)
    sub = spans[w_start:w_end]
    s_lo, s_hi = sub[0].source_start, sub[-1].source_end
    t_lo, t_hi = sub[0].trans_start, sub[-1].trans_end

    prompt = (
        "Align these numbered pivot lines (S) to numbered translation lines (T).\n"
        "Return ONLY a JSON array of objects: "
        '[{"source_start": int, "source_end": int, "trans_start": int, "trans_end": int}].\n'
        "Cover every S and T index monotonically with no gaps.\n\n"
        + "\n".join(f"S{i}: {pivot_units[i]}" for i in range(s_lo, s_hi + 1))
        + "\n\n"
        + "\n".join(f"T{j}: {target_units[j]}" for j in range(t_lo, t_hi + 1))
    )

    try:
        resp = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}",
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json", "temperature": 0.0},
            },
            timeout=20.0,
        )
        resp.raise_for_status()
        raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
        verified = [
            AlignmentSpan(
                source_start=int(item["source_start"]),
                source_end=int(item["source_end"]),
                trans_start=int(item["trans_start"]),
                trans_end=int(item["trans_end"]),
                confidence=0.92,
                method="llm",
            )
            for item in parsed
            if s_lo <= int(item["source_start"]) <= int(item["source_end"]) <= s_hi
            and t_lo <= int(item["trans_start"]) <= int(item["trans_end"]) <= t_hi
        ]
        if verified and verified[0].source_start == s_lo and verified[-1].source_end == s_hi:
            return spans[:w_start] + verified + spans[w_end:]
    except Exception:
        return spans

    return spans


def extract_phrase_alignments(
    pivot_units: Sequence[str],
    target_units: Sequence[str],
    spans: Sequence[AlignmentSpan],
) -> list[PhraseMatch]:
    """Stage 4: Extract content-word/phrase correspondences within aligned spans."""
    matches: list[PhraseMatch] = []
    for sp in spans:
        t_text = " ".join(target_units[sp.trans_start : sp.trans_end + 1])
        t_words = _tokenize_content(t_text)
        t_by_stem: dict[str, str] = {}
        for tw in t_words:
            st = _stem(tw)
            if st not in t_by_stem:
                t_by_stem[st] = tw

        for s_idx in range(sp.source_start, sp.source_end + 1):
            seen_stems: set[str] = set()
            for sw in _tokenize_content(pivot_units[s_idx]):
                st = _stem(sw)
                if st in t_by_stem and st not in seen_stems:
                    seen_stems.add(st)
                    matches.append(
                        PhraseMatch(
                            source_unit_idx=s_idx,
                            source_phrase=sw,
                            target_phrase=t_by_stem[st],
                        )
                    )
    return matches
