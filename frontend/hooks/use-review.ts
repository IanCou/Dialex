"use client"

import { useCallback, useRef, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

/* ── Types ─────────────────────────────────────────────────────────────── */

export interface DimensionScore {
  name: string
  score: number
  feedback: string
}

export interface SegmentReview {
  segment_index: number
  overall_score: number
  dimensions: DimensionScore[]
  strengths: string[]
  improvements: string[]
  summary: string
  rag_context: string[]
}

export interface FinalSummary {
  overall_score: number
  dimensions: DimensionScore[]
  overall_assessment: string
  strengths: string[]
  improvements: string[]
  recommendations: string[]
}

interface Emotion {
  name: string
  value: number
  color: string
}

interface TranscriptEntry {
  speaker: "user" | "ai"
  text: string
  timestamp: number
}

/* ── Hook ──────────────────────────────────────────────────────────────── */

export function useReview() {
  const [segmentReviews, setSegmentReviews] = useState<SegmentReview[]>([])
  const [finalSummary, setFinalSummary] = useState<FinalSummary | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState({ current: 0, total: 0 })
  const abortRef = useRef(false)

  /**
   * Sequentially reviews each user speech segment, then fetches a final
   * holistic summary from the backend.
   */
  const startReview = useCallback(
    async (
      transcript: TranscriptEntry[],
      topic: string,
      userSide: string,
      difficulty: string,
      durationSeconds?: number,
      wpm?: number,
      emotions?: Emotion[],
    ) => {
      // Extract only user segments
      const userSegments = transcript.filter((e) => e.speaker === "user")
      if (userSegments.length === 0) return

      abortRef.current = false
      setIsProcessing(true)
      setSegmentReviews([])
      setFinalSummary(null)
      setProgress({ current: 0, total: userSegments.length })

      const reviews: SegmentReview[] = []

      // Build preceding context from all transcript entries up to each user segment
      for (let i = 0; i < userSegments.length; i++) {
        if (abortRef.current) break

        setProgress({ current: i + 1, total: userSegments.length })

        // Preceding context: all entries before this user segment
        const segTimestamp = userSegments[i].timestamp
        const preceding = transcript
          .filter((e) => e.timestamp < segTimestamp)
          .map((e) => `${e.speaker === "user" ? "You" : "AI"}: ${e.text}`)
          .join("\n")

        // Find the closest preceding AI speech for opponent context
        let opponentText: string | null = null
        const userIdx = transcript.indexOf(userSegments[i])
        for (let j = userIdx - 1; j >= 0; j--) {
          if (transcript[j].speaker === "ai") {
            opponentText = transcript[j].text
            break
          }
        }

        try {
          const res = await fetch(`${BACKEND_URL}/api/review/segment`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              segment_text: userSegments[i].text,
              segment_index: i,
              total_segments: userSegments.length,
              topic,
              user_side: userSide,
              difficulty,
              preceding_context: preceding || null,
              emotions: emotions ?? [],
              wpm: wpm ?? null,
              opponent_text: opponentText,
            }),
          })

          if (res.ok) {
            const data = await res.json()
            const review: SegmentReview = {
              segment_index: data.segment_index,
              overall_score: data.overall_score,
              dimensions: data.dimensions,
              strengths: data.strengths,
              improvements: data.improvements,
              summary: data.summary,
              rag_context: data.rag_context ?? [],
            }
            reviews.push(review)
            setSegmentReviews((prev) => [...prev, review])
          }
        } catch {
          // continue with remaining segments
        }
      }

      // Fetch final summary
      if (reviews.length > 0 && !abortRef.current) {
        try {
          const res = await fetch(`${BACKEND_URL}/api/review/summary`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              topic,
              user_side: userSide,
              difficulty,
              segment_reviews: reviews,
              duration_seconds: durationSeconds ?? null,
              wpm: wpm ?? null,
            }),
          })

          if (res.ok) {
            setFinalSummary((await res.json()) as FinalSummary)
          }
        } catch {
          // non-critical
        }
      }

      setIsProcessing(false)
    },
    [],
  )

  const cancelReview = useCallback(() => {
    abortRef.current = true
  }, [])

  return {
    segmentReviews,
    finalSummary,
    isProcessing,
    progress,
    startReview,
    cancelReview,
    setSegmentReviews,
    setFinalSummary,
  }
}
