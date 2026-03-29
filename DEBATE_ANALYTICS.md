# Debate Analytics

The debate analytics system provides multi-layered AI-powered performance evaluation. It combines real-time segment scoring, post-debate judging with ELO ratings, and timestamped video feedback — all powered by Google Gemini and enhanced with RAG-based evidence retrieval.

---

## Architecture Overview

```
User completes debate
        │
        ├──► Segment Review (/api/review/segment)     ── per-turn scoring (6 dimensions)
        │         └──► Summary (/api/review/summary)   ── aggregated assessment
        │
        ├──► ELO Judging (/api/elo/judge)              ── 7-category weighted scoring + rating change
        │
        └──► Video Analytics (background task)         ── timestamped feedback on recording
```

---

## 1. Segment-Level Review

Each user turn is individually scored across **6 dimensions** (0-100) using Gemini with RAG context from ChromaDB.

**Endpoint:** `POST /api/review/segment`

### Scoring Dimensions

| Dimension | What it measures |
|-----------|-----------------|
| Argumentation | Strength of arguments, logical coherence |
| Rebuttals | How well the user countered opponent points |
| Clarity | Expression clarity and conciseness |
| Evidence | Use of facts and supporting evidence |
| Delivery | Speaking pace, tone, emotional control |
| Structure | Organization — opening, development, closing |

### How it works

The system prompt instructs Gemini to act as an expert debate coach. Scores are extracted from the response using regex:

```python
SCORE_PATTERN = re.compile(
    r"(Argumentation|Rebuttals|Clarity|Evidence|Delivery|Structure)\s*[-:–—]\s*(NA|N/A|\d{1,3})",
    re.IGNORECASE,
)
```

Each segment request includes metadata (emotions, WPM, opponent context) and up to 5 relevant documents retrieved from ChromaDB:

```python
rag_context = _query_rag_context(req.segment_text, req.topic)
# ...
results = collection.query(
    query_texts=[query],
    n_results=min(n_results, doc_count),
)
```

### Final Summary

After all segments are processed, `POST /api/review/summary` averages scores and generates an overall assessment:

```python
def _average_scores(all_scores: List[dict]) -> SegmentScores:
    result = {}
    for dim in SCORE_FIELDS:
        values = [s[dim] for s in all_scores if s.get(dim) is not None]
        result[dim] = round(sum(values) / len(values), 1) if values else None
    return SegmentScores(**result)
```

The summary returns: `overall_assessment`, `strengths`, `improvements`, `final_scores`, and `overall_score`.

---

## 2. ELO Judging System

Post-debate, Gemini judges the full transcript and computes ELO rating changes.

**Endpoint:** `POST /api/elo/judge`

### Scoring Categories & Weights

```python
CATEGORY_WEIGHTS = {
    "argument_quality": 0.25,
    "rebuttal_effectiveness": 0.20,
    "rhetoric": 0.15,
    "structure": 0.15,
    "knowledge": 0.10,
    "delivery": 0.10,
    "presence": 0.05,
}
```

Five categories (`argument_quality`, `rebuttal_effectiveness`, `structure`, `rhetoric`, `knowledge`) are scored by Gemini. Two additional categories are derived from frontend metrics:

### Delivery Score (from WPM + emotions)

```python
def _compute_delivery_score(metrics):
    # 130-160 WPM is ideal → 90 points
    if 130 <= metrics.wpm <= 160:
        scores.append(90.0)
    elif metrics.wpm < 130:
        scores.append(max(40.0, 90.0 - (130 - metrics.wpm) * 0.8))
    else:
        scores.append(max(40.0, 90.0 - (metrics.wpm - 160) * 0.8))
    # Emotion values averaged in if available
```

### Presence Score (from visual analysis)

```python
def _compute_presence_score(metrics):
    va = metrics.visual_analysis
    values = [va.get("gestureScore", 0), va.get("eyeContact", 0), va.get("postureScore", 0)]
    valid = [v for v in values if isinstance(v, (int, float)) and v > 0]
    return sum(valid) / len(valid) if valid else None
```

### Composite & ELO Calculation

The weighted composite determines the winner:

```python
def _compute_composite(category_scores: dict) -> float:
    total = 0.0
    weight_sum = 0.0
    for cat, weight in CATEGORY_WEIGHTS.items():
        if cat in category_scores and category_scores[cat] is not None:
            total += category_scores[cat] * weight
            weight_sum += weight
    return total / weight_sum if weight_sum > 0 else 0.0
```

Win/loss/draw is determined by a 2-point margin, then ELO is updated using the standard formula (K=32):

```python
def _calc_elo_change(rating_a, rating_b, score_a):
    expected = 1.0 / (1.0 + math.pow(10, (rating_b - rating_a) / 400.0))
    return round(K_FACTOR * (score_a - expected))
```

AI opponents have fixed ratings: easy=1000, medium=1400, hard=1800, expert=2200.

---

## 3. Video Analytics (Post-Recording)

After a debate recording is uploaded, a background task processes each transcript chunk through Gemini to generate timestamped feedback.

**Upload:** `POST /api/debate/{id}/upload-recording`
**Poll:** `GET /api/debate/{id}/analytics`
**Stream:** `GET /api/debate/{id}/video` (supports HTTP Range)

### Feedback Categories

| Category | Description |
|----------|-------------|
| `argument_quality` | Strength of arguments and evidence usage |
| `body_language` | Physical presentation quality |
| `logical_fallacy` | Detection of logical errors |
| `missed_rebuttal` | Opportunities the debater didn't address |

Each feedback item has a severity (`info`, `warning`, `critical`), a note, and a direct transcript quote.

### Processing Pipeline

```python
async def run_video_analytics(debate_id: str):
    for chunk in debate.transcript_chunks:
        prompt = f"""You are analyzing a segment of a competitive debate.
        Transcript ({chunk.start_ms}ms - {chunk.end_ms}ms):
        \"\"\"{chunk.text}\"\"\"
        Respond with a JSON object:
        {{
          "timestamp_ms": ...,
          "category": "argument_quality|body_language|logical_fallacy|missed_rebuttal",
          "severity": "info|warning|critical",
          "note": "one concise sentence of actionable feedback",
          "transcript_ref": "direct quote from transcript"
        }}
        If this segment has no notable feedback, return null."""

        # Parse response, append FeedbackItem to debate document
```

Status transitions: `pending` -> `processing` -> `complete` / `error`.

---

## 4. Frontend Display

### Results Dashboard (`/debate/ai/results`)

- **Quick stats**: words spoken, average WPM, turns taken
- **Segment cards**: expandable per-turn feedback with score badges (ARG, REB, CLR, etc.)
- **Skill radar chart**: canvas-rendered spider chart across 6 dimensions
- **Voice analytics**: pacing indicator with 130-160 WPM target zone, emotion profile bars
- **Overall summary**: score ring (color-coded), strengths list, improvements list
- **Full transcript**: collapsible, color-coded by speaker

### Video Review Page (`/debate/[id]/review`)

- **Video player** with custom controls and WebM duration workaround
- **Feedback seek bar**: colored tick marks on the progress bar per feedback category
  - Blue = argument quality, Purple = body language, Amber = logical fallacy, Pink = missed rebuttal
- **Feedback timeline**: scrollable sidebar synced to video playback, click to seek

### Frontend Hooks

- **`use-review.ts`**: Drives segment-by-segment review — sends each user turn to `/api/review/segment`, then fetches the summary
- **`use-analytics.ts`**: Polls `GET /api/debate/{id}/analytics` every 3 seconds until status is `complete` or `error`

---

## Key Data Models

```typescript
// Segment scores (review system)
interface SegmentScores {
  argumentation: number | null
  rebuttals: number | null
  clarity: number | null
  evidence: number | null
  delivery: number | null
  structure: number | null
}

// Video feedback item
interface FeedbackItem {
  timestamp_ms: number
  category: "argument_quality" | "body_language" | "logical_fallacy" | "missed_rebuttal"
  severity: "info" | "warning" | "critical"
  note: string
  transcript_ref: string
}

// ELO judge result
interface DebateResult {
  user_score: number        // 0-100 weighted composite
  opponent_score: number
  result: "win" | "loss" | "draw"
  elo_before: number
  elo_after: number
  elo_change: number
  score_breakdown: object   // per-category scores, weights, and sources
}
```
