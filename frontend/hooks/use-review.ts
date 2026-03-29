"use client"

import { useCallback, useRef, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

export interface SegmentScores {
  argumentation: number | null
  rebuttals: number | null
  clarity: number | null
  evidence: number | null
  delivery: number | null
  structure: number | null
}

export interface SegmentReview {
  segmentIndex: number
  text: string
  timestamp: number
  feedback: string
  scores: SegmentScores
  ragContext: string[]
  status: "pending" | "loading" | "done" | "error"
}

export interface FinalSummary {
  overallAssessment: string
  strengths: string[]
  improvements: string[]
  finalScores: SegmentScores
  overallScore: number
}

interface Emotion {
  name: string
  value: number
  color: string
}

interface TranscriptEntry {
  id: number
  speaker: "user" | "ai"
  text: string
  timestamp: number
}

interface DebateResults {
  topic: string
  side: "for" | "against"
  difficulty: string
  durationSeconds: number
  wordsPerMinute: number
  emotions: Emotion[]
  transcript: TranscriptEntry[]
}

const EMPTY_SCORES: SegmentScores = {
  argumentation: null,
  rebuttals: null,
  clarity: null,
  evidence: null,
  delivery: null,
  structure: null,
}

export function useReview() {
  const [segmentReviews, setSegmentReviews] = useState<SegmentReview[]>([])
  const [finalSummary, setFinalSummary] = useState<FinalSummary | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState({ completed: 0, total: 0 })
  const abortRef = useRef(false)

  const startReview = useCallback(async (results: DebateResults) => {
    abortRef.current = false

    // Filter to user turns only
    const userSegments = results.transcript.filter((e) => e.speaker === "user")
    if (userSegments.length === 0) return

    // Initialize all segments as pending
    const initial: SegmentReview[] = userSegments.map((entry, i) => ({
      segmentIndex: i,
      text: entry.text,
      timestamp: entry.timestamp,
      feedback: "",
      scores: { ...EMPTY_SCORES },
      ragContext: [],
      status: "pending",
    }))

    setSegmentReviews(initial)
    setFinalSummary(null)
    setIsProcessing(true)
    setProgress({ completed: 0, total: userSegments.length })

    const completedFeedbacks: string[] = []
    const completedScores: Record<string, number | null>[] = []

    // Build a map of preceding opponent text for each user segment.
    // For each user entry in the transcript, find the closest preceding AI entry.
    const transcript = results.transcript
    const opponentTextForSegment: (string | null)[] = userSegments.map(
      (userEntry) => {
        const userIdx = transcript.indexOf(userEntry)
        // Walk backwards from the user entry to find the preceding AI speech
        for (let j = userIdx - 1; j >= 0; j--) {
          if (transcript[j].speaker === "ai") {
            return transcript[j].text
          }
        }
        return null
      }
    )

    // Process segments sequentially
    for (let i = 0; i < userSegments.length; i++) {
      if (abortRef.current) break

      const segment = userSegments[i]

      // Set current segment to loading
      setSegmentReviews((prev) =>
        prev.map((s, idx) => (idx === i ? { ...s, status: "loading" } : s))
      )

      try {
        const res = await fetch(`${BACKEND_URL}/api/review/segment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            segment_text: segment.text,
            segment_index: i,
            topic: results.topic,
            user_side: results.side,
            difficulty: results.difficulty,
            emotions: results.emotions,
            wpm: results.wordsPerMinute || null,
            timestamp: segment.timestamp,
            opponent_text: opponentTextForSegment[i],
          }),
        })

        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        const data = await res.json()

        const scores: SegmentScores = {
          argumentation: data.scores.argumentation ?? null,
          rebuttals: data.scores.rebuttals ?? null,
          clarity: data.scores.clarity ?? null,
          evidence: data.scores.evidence ?? null,
          delivery: data.scores.delivery ?? null,
          structure: data.scores.structure ?? null,
        }

        completedFeedbacks.push(data.feedback)
        completedScores.push(scores)

        setSegmentReviews((prev) =>
          prev.map((s, idx) =>
            idx === i
              ? {
                  ...s,
                  feedback: data.feedback,
                  scores,
                  ragContext: data.rag_context ?? [],
                  status: "done",
                }
              : s
          )
        )
      } catch (err) {
        console.error(`Segment ${i} review failed:`, err)
        completedFeedbacks.push("")
        completedScores.push({ ...EMPTY_SCORES })

        setSegmentReviews((prev) =>
          prev.map((s, idx) => (idx === i ? { ...s, status: "error" } : s))
        )
      }

      setProgress({ completed: i + 1, total: userSegments.length })
    }

    // Fetch final summary
    if (!abortRef.current && completedFeedbacks.some((f) => f.length > 0)) {
      try {
        const res = await fetch(`${BACKEND_URL}/api/review/summary`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: results.topic,
            user_side: results.side,
            difficulty: results.difficulty,
            duration_seconds: results.durationSeconds,
            wpm: results.wordsPerMinute || null,
            segment_feedbacks: completedFeedbacks,
            segment_scores: completedScores,
          }),
        })

        if (res.ok) {
          const data = await res.json()
          setFinalSummary({
            overallAssessment: data.overall_assessment,
            strengths: data.strengths ?? [],
            improvements: data.improvements ?? [],
            finalScores: {
              argumentation: data.final_scores.argumentation ?? null,
              rebuttals: data.final_scores.rebuttals ?? null,
              clarity: data.final_scores.clarity ?? null,
              evidence: data.final_scores.evidence ?? null,
              delivery: data.final_scores.delivery ?? null,
              structure: data.final_scores.structure ?? null,
            },
            overallScore: data.overall_score ?? 0,
          })
        }
      } catch (err) {
        console.error("Summary fetch failed:", err)
      }
    }

    setIsProcessing(false)
  }, [])

  return { segmentReviews, finalSummary, isProcessing, progress, startReview }
}
