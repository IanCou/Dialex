"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EmotionIndicator } from "@/components/emotion-indicator"
import { SkillRadar } from "@/components/skill-radar"
import { ArgumentFlow } from "@/components/argument-flow"
import type { ArgumentFlowData } from "@/components/argument-flow"
import { useReview } from "@/hooks/use-review"
import type { SegmentReview } from "@/hooks/use-review"
import {
  ArrowLeft,
  Clock,
  Mic,
  MessageSquare,
  Activity,
  TrendingUp,
  Sparkles,
  RotateCcw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Brain,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Video,
} from "lucide-react"
import { cn } from "@/lib/utils"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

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
  feedback?: {
    type: "good" | "suggestion" | "warning"
    message: string
  }
}

interface DebateResults {
  debateId?: string
  topic: string
  side: "for" | "against"
  difficulty: string
  durationSeconds: number
  wordsPerMinute: number
  emotions: Emotion[]
  transcript: TranscriptEntry[]
}

interface GeminiSummary {
  overall_assessment: string
  strengths: string[]
  improvements: string[]
  score: number
  logical_fallacies?: string[]
  reasoning_breakdown?: string
  source?: string
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

function ScoreRing({ value, label, color }: { value: number; label: string; color: string }) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const dash = (value / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-24">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r={radius} fill="none" stroke="currentColor" strokeWidth="6"
            className="text-secondary" />
          <circle
            cx="48" cy="48" r={radius} fill="none"
            stroke={color} strokeWidth="6"
            strokeDasharray={`${dash} ${circumference}`}
            strokeLinecap="round"
            className="transition-all duration-1000"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold tabular-nums">{value}</span>
        </div>
      </div>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  )
}

function ScoreBar({ label, score, color }: { label: string; score: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{score}</span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className="absolute h-full rounded-full transition-all duration-700"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
    </div>
  )
}

function RagContextBlock({ context }: { context: string[] }) {
  if (context.length === 0) return null
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-[oklch(0.65_0.15_280)]">Evidence Context Used</div>
      {context.map((doc, i) => (
        <div key={i} className="flex items-start gap-1.5 text-xs">
          <BookOpen className="size-3 shrink-0 mt-0.5 text-[oklch(0.65_0.15_280)]" />
          <span className="text-muted-foreground line-clamp-2">{doc}</span>
        </div>
      ))}
    </div>
  )
}

function SegmentCard({
  review,
  index,
  isExpanded,
  onToggle,
  userText,
}: {
  review: SegmentReview
  index: number
  isExpanded: boolean
  onToggle: () => void
  userText: string
}) {
  const scoreColor =
    review.overall_score >= 75
      ? "oklch(0.7 0.18 160)"
      : review.overall_score >= 50
        ? "oklch(0.75 0.15 45)"
        : "oklch(0.65 0.2 20)"

  return (
    <Card className="border-border bg-card overflow-hidden">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between p-4 text-left hover:bg-secondary/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex size-8 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: scoreColor }}
          >
            {review.overall_score}
          </div>
          <div>
            <div className="text-sm font-medium">Segment {index + 1}</div>
            <div className="text-xs text-muted-foreground line-clamp-1 max-w-md">
              {userText}
            </div>
          </div>
        </div>
        {isExpanded ? (
          <ChevronUp className="size-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 text-muted-foreground" />
        )}
      </button>

      {isExpanded && (
        <CardContent className="border-t border-border pt-4 space-y-4">
          {/* Summary */}
          <p className="text-sm leading-relaxed">{review.summary}</p>

          {/* Dimension scores */}
          <div className="space-y-3">
            {review.dimensions.map((dim) => (
              <div key={dim.name} className="space-y-1">
                <ScoreBar
                  label={dim.name}
                  score={dim.score}
                  color={
                    dim.score >= 75
                      ? "oklch(0.7 0.18 160)"
                      : dim.score >= 50
                        ? "oklch(0.75 0.15 45)"
                        : "oklch(0.65 0.2 20)"
                  }
                />
                <p className="text-xs text-muted-foreground pl-1">{dim.feedback}</p>
              </div>
            ))}
          </div>

          {/* Strengths & Improvements */}
          <div className="grid gap-3 sm:grid-cols-2">
            {review.strengths.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[oklch(0.7_0.18_160)]">Strengths</div>
                {review.strengths.map((s, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-xs">
                    <CheckCircle2 className="size-3 shrink-0 mt-0.5 text-[oklch(0.7_0.18_160)]" />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            )}
            {review.improvements.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-accent">To Improve</div>
                {review.improvements.map((s, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-xs">
                    <AlertCircle className="size-3 shrink-0 mt-0.5 text-accent" />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RAG Evidence Context */}
          {review.rag_context && <RagContextBlock context={review.rag_context} />}
        </CardContent>
      )}
    </Card>
  )
}

export default function DebateResultsPage() {
  const router = useRouter()
  const [results, setResults] = useState<DebateResults | null>(null)
  const [geminiSummary, setGeminiSummary] = useState<GeminiSummary | null>(null)
  const [k2Summary, setK2Summary] = useState<GeminiSummary | null>(null)
  const [isGeminiLoading, setIsGeminiLoading] = useState(false)
  const [isK2Loading, setIsK2Loading] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [eloChange, setEloChange] = useState<number | null>(null)
  const [eloAfter, setEloAfter] = useState<number | null>(null)
  const [hasSaved, setHasSaved] = useState(false)

  // Argument flow state
  const [argumentFlow, setArgumentFlow] = useState<ArgumentFlowData | null>(null)
  const [isFlowLoading, setIsFlowLoading] = useState(false)

  // Segment review state
  const [expandedSegments, setExpandedSegments] = useState<Set<number>>(new Set())
  const [showTranscript, setShowTranscript] = useState(false)
  const reviewStartedRef = useRef(false)
  const {
    segmentReviews,
    finalSummary: reviewSummary,
    isProcessing: isReviewProcessing,
    progress: reviewProgress,
    startReview,
    setSegmentReviews,
    setFinalSummary: setReviewSummary,
  } = useReview()

  useEffect(() => {
    setMounted(true)
    try {
      // Read user-scoped results key
      const userStr = localStorage.getItem("user")
      const userEmail = userStr ? JSON.parse(userStr)?.email ?? "" : ""
      const raw = localStorage.getItem(`dialex_debate_results_${userEmail}`)
      if (raw) {
        const parsed = JSON.parse(raw) as DebateResults
        setResults(parsed)
        const debateId = parsed.debateId ?? ""

        // Check if analysis is already cached
        const cachedAnalysis = localStorage.getItem(`dialex_analysis_${debateId}`)
        if (cachedAnalysis) {
          try {
            const cached = JSON.parse(cachedAnalysis)
            if (cached.gemini) setGeminiSummary(cached.gemini as GeminiSummary)
            if (cached.k2) setK2Summary(cached.k2 as GeminiSummary)
            // Check if already saved
            if (localStorage.getItem(`dialex_saved_${debateId}`)) {
              setHasSaved(true)
            }
            return // skip re-fetching
          } catch { /* fall through to fetch */ }
        }

        const body = JSON.stringify({
          transcript: parsed.transcript.map((e) => ({
            speaker: e.speaker,
            text: e.text,
            timestamp: e.timestamp,
          })),
          topic: parsed.topic,
          user_side: parsed.side,
          difficulty: parsed.difficulty,
          duration_seconds: parsed.durationSeconds,
          wpm: parsed.wordsPerMinute || null,
        })

        let geminiResult: GeminiSummary | null = null
        let k2Result: GeminiSummary | null = null

        const cacheResults = () => {
          // Cache once both finish (even if one is null)
          try {
            localStorage.setItem(`dialex_analysis_${debateId}`, JSON.stringify({
              gemini: geminiResult,
              k2: k2Result,
            }))
          } catch { /* storage full — non-critical */ }
        }

        // Fetch Gemini summary
        setIsGeminiLoading(true)
        fetch(`${BACKEND_URL}/api/debate/summarize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...JSON.parse(body), force_provider: "gemini" }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data) {
              geminiResult = data as GeminiSummary
              setGeminiSummary(geminiResult)
            }
          })
          .catch(() => {})
          .finally(() => { setIsGeminiLoading(false); cacheResults() })

        // Helper to fetch argument flow (called after K2 finishes to avoid rate-limit)
        const fetchArgumentFlow = () => {
          const cachedFlow = localStorage.getItem(`dialex_flow_${debateId}`)
          if (cachedFlow) {
            try {
              setArgumentFlow(JSON.parse(cachedFlow) as ArgumentFlowData)
              return
            } catch { /* fall through to fetch */ }
          }
          setIsFlowLoading(true)
          fetch(`${BACKEND_URL}/api/debate/argument-flow`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript: parsed.transcript.map((e) => ({
                speaker: e.speaker,
                text: e.text,
                timestamp: e.timestamp,
              })),
              topic: parsed.topic,
              user_side: parsed.side,
            }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (data) {
                setArgumentFlow(data as ArgumentFlowData)
                try {
                  localStorage.setItem(`dialex_flow_${debateId}`, JSON.stringify(data))
                } catch { /* storage full */ }
              }
            })
            .catch(() => {})
            .finally(() => setIsFlowLoading(false))
        }

        // Fetch K2 summary, then start argument flow after it completes
        // (K2 rate-limits concurrent requests)
        setIsK2Loading(true)
        fetch(`${BACKEND_URL}/api/debate/summarize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...JSON.parse(body), force_provider: "k2" }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data) {
              k2Result = data as GeminiSummary
              setK2Summary(k2Result)
            }
          })
          .catch(() => {})
          .finally(() => {
            setIsK2Loading(false)
            cacheResults()
            fetchArgumentFlow()
          })
      }
    } catch {
      // malformed data — just show empty
    }
  }, [])

  // Auto-start segment review when results are available (with caching)
  useEffect(() => {
    if (!results || reviewStartedRef.current) return
    const userSegments = results.transcript.filter((e) => e.speaker === "user")
    if (userSegments.length === 0) return

    // Check for cached segment reviews
    const debateId = results.debateId ?? ""
    const cachedReviews = localStorage.getItem(`dialex_reviews_${debateId}`)
    if (cachedReviews) {
      try {
        const cached = JSON.parse(cachedReviews)
        if (cached.segments?.length > 0) {
          reviewStartedRef.current = true
          setSegmentReviews(cached.segments as SegmentReview[])
          if (cached.summary) setReviewSummary(cached.summary)
          return
        }
      } catch { /* fall through */ }
    }

    reviewStartedRef.current = true
    startReview(
      results.transcript.map((e) => ({
        speaker: e.speaker,
        text: e.text,
        timestamp: e.timestamp,
      })),
      results.topic,
      results.side,
      results.difficulty,
      results.durationSeconds,
      results.wordsPerMinute,
      results.emotions,
    )
  }, [results, startReview, setSegmentReviews, setReviewSummary])

  // Cache segment reviews when processing completes
  useEffect(() => {
    if (isReviewProcessing || segmentReviews.length === 0 || !results) return
    const debateId = results.debateId ?? ""
    if (!debateId) return
    try {
      localStorage.setItem(`dialex_reviews_${debateId}`, JSON.stringify({
        segments: segmentReviews,
        summary: reviewSummary,
      }))
    } catch { /* storage full — non-critical */ }
  }, [isReviewProcessing, segmentReviews, reviewSummary, results])

  // Save debate to backend once summary is available (or if it fails)
  // Use first available summary for saving
  const summary = geminiSummary || k2Summary
  const isSummarizing = isGeminiLoading && isK2Loading

  useEffect(() => {
    if (hasSaved || !results || isSummarizing) return
    // Wait until at least one summary is done
    if (isGeminiLoading && isK2Loading) return
    const userStr = localStorage.getItem("user")
    if (!userStr) return

    // Dedup: check if this exact debate was already saved
    const debateId = results.debateId ?? ""
    if (debateId && localStorage.getItem(`dialex_saved_${debateId}`)) {
      setHasSaved(true)
      return
    }

    try {
      const user = JSON.parse(userStr)
      const score = summary?.score ?? (results.wordsPerMinute >= 130 && results.wordsPerMinute <= 160 ? 75 : 55)

      setHasSaved(true)
      // Mark as saved immediately so refreshes won't duplicate
      if (debateId) localStorage.setItem(`dialex_saved_${debateId}`, "true")

      fetch(`${BACKEND_URL}/api/history/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_email: user.email,
          topic: results.topic,
          side: results.side,
          difficulty: results.difficulty,
          score,
          duration_seconds: results.durationSeconds,
          strengths: summary?.strengths ?? [],
          improvements: summary?.improvements ?? [],
          overall_assessment: summary?.overall_assessment ?? "",
          // Full debate data for the debates collection
          transcript: results.transcript.map((e) => ({
            speaker: e.speaker,
            text: e.text,
            timestamp: e.timestamp,
          })),
          segment_reviews: segmentReviews.map((r) => ({
            segment_index: r.segment_index,
            overall_score: r.overall_score,
            dimensions: r.dimensions,
            strengths: r.strengths,
            improvements: r.improvements,
            summary: r.summary,
          })),
          gemini_summary: geminiSummary ?? null,
          k2_summary: k2Summary ?? null,
          argument_flow: argumentFlow ?? null,
          emotions: results.emotions ?? [],
          wpm: results.wordsPerMinute ?? null,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            setEloChange(data.elo_change)
            setEloAfter(data.elo_after)
            const updatedUser = { ...user, elo: data.elo_after, wins: data.user.wins, losses: data.user.losses, debate_history: data.user.debate_history }
            localStorage.setItem("user", JSON.stringify(updatedUser))
          }
        })
        .catch(() => {
          // If save failed, remove the saved marker so next refresh retries
          if (debateId) localStorage.removeItem(`dialex_saved_${debateId}`)
        })
    } catch { /* ignore */ }
  }, [results, geminiSummary, k2Summary, isGeminiLoading, isK2Loading, hasSaved, segmentReviews, argumentFlow])

  if (!mounted) return null

  if (!results) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="mb-6 flex justify-center">
          <div className="flex size-20 items-center justify-center rounded-full bg-secondary">
            <Activity className="size-10 text-muted-foreground" />
          </div>
        </div>
        <h1 className="mb-2 text-2xl font-bold">No Results Found</h1>
        <p className="mb-8 text-muted-foreground">
          Complete a debate session to see your analytics here.
        </p>
        <Button onClick={() => router.push("/debate/ai")}>
          <ArrowLeft className="mr-2 size-4" />
          Go to AI Debate
        </Button>
      </div>
    )
  }

  const totalWords = results.transcript
    .filter((e) => e.speaker === "user")
    .reduce((acc, e) => acc + e.text.split(" ").length, 0)

  // Use Gemini score if available, otherwise derive from real metrics
  const overallScore = summary?.score ?? (
    results.wordsPerMinute >= 130 && results.wordsPerMinute <= 160 ? 75 : 55
  )

  const overallColor =
    overallScore >= 75 ? "oklch(0.7 0.18 160)"
    : overallScore >= 50 ? "oklch(0.75 0.15 45)"
    : "oklch(0.65 0.2 20)"

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="mb-3 -ml-2 text-muted-foreground hover:text-foreground"
            onClick={() => router.push("/debate/ai")}
          >
            <ArrowLeft className="mr-2 size-4" />
            Back to AI Debate
          </Button>
          <h1 className="text-3xl font-bold">Debate Results</h1>
          <div className="mt-1 flex items-center gap-3">
            <p className="text-muted-foreground">Here&apos;s how you performed</p>
            {eloChange !== null && (
              <Badge variant="outline" className={cn(
                "text-sm font-semibold",
                eloChange >= 0
                  ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)] bg-[oklch(0.7_0.18_160/0.1)]"
                  : "border-destructive text-destructive bg-destructive/10"
              )}>
                {eloChange >= 0 ? "+" : ""}{eloChange} ELO
              </Badge>
            )}
            {eloAfter !== null && (
              <span className="text-sm text-muted-foreground">Rating: {eloAfter}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {results.debateId && (
            <Button variant="outline" onClick={() => router.push(`/debate/${results.debateId}/review`)}>
              <Video className="mr-2 size-4" />
              Video Review
            </Button>
          )}
          <Button onClick={() => router.push("/debate/ai")}>
            <RotateCcw className="mr-2 size-4" />
            Debate Again
          </Button>
        </div>
      </div>

      {/* Topic banner */}
      <Card className="mb-6 border-border bg-card">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground">Topic</div>
              <div className="mt-1 font-medium">{results.topic}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="outline" className={cn(
                results.side === "for"
                  ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                  : "border-destructive text-destructive"
              )}>
                {results.side === "for" ? "For" : "Against"}
              </Badge>
              <Badge variant="outline">{results.difficulty.charAt(0).toUpperCase() + results.difficulty.slice(1)}</Badge>
              <div className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
                <Clock className="size-3.5 text-muted-foreground" />
                <span className="font-mono font-medium">{formatTime(results.durationSeconds)}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Overall score + quick stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Card className="border-border bg-card sm:col-span-1">
          <CardContent className="flex flex-col items-center justify-center p-6">
            <ScoreRing value={overallScore} label="Overall Score" color={overallColor} />
          </CardContent>
        </Card>
        <Card className="border-border bg-card sm:col-span-3">
          <CardContent className="grid grid-cols-3 divide-x divide-border p-0">
            {[
              { label: "Words Spoken", value: totalWords.toString(), icon: <Mic className="size-5" /> },
              { label: "Avg WPM", value: results.wordsPerMinute.toString(), icon: <Activity className="size-5" /> },
              { label: "Turns Taken", value: results.transcript.filter(e => e.speaker === "user").length.toString(), icon: <MessageSquare className="size-5" /> },
            ].map(({ label, value, icon }) => (
              <div key={label} className="flex flex-col items-center justify-center gap-1 p-6 text-center">
                <div className="text-muted-foreground">{icon}</div>
                <div className="text-2xl font-bold tabular-nums">{value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Dual Summary: Gemini + K2 Side by Side */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {/* Gemini Summary */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-5 text-accent" />
              Gemini Analysis
              {isGeminiLoading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              <Badge variant="outline" className="ml-auto text-xs">
                Google Gemini
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isGeminiLoading ? (
              <div className="flex items-center gap-3 py-4">
                <Loader2 className="size-5 animate-spin text-accent" />
                <p className="text-sm text-muted-foreground">Analyzing with Gemini...</p>
              </div>
            ) : geminiSummary ? (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed">{geminiSummary.overall_assessment}</p>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Score:</span>
                  <span className="text-lg font-bold">{geminiSummary.score}/100</span>
                </div>
                {geminiSummary.strengths.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-[oklch(0.7_0.18_160)]">Strengths</div>
                    {geminiSummary.strengths.map((s, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-lg bg-[oklch(0.7_0.18_160/0.08)] p-3">
                        <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[oklch(0.7_0.18_160)]" />
                        <span className="text-sm">{s}</span>
                      </div>
                    ))}
                  </div>
                )}
                {geminiSummary.improvements.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-accent">Areas for Improvement</div>
                    {geminiSummary.improvements.map((s, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-lg bg-accent/5 p-3">
                        <AlertCircle className="size-4 shrink-0 mt-0.5 text-accent" />
                        <span className="text-sm">{s}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Unable to generate Gemini analysis.</p>
            )}
          </CardContent>
        </Card>

        {/* K2 Think V2 Summary */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="size-5 text-[oklch(0.75_0.15_280)]" />
              K2 Think V2 Analysis
              {isK2Loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              <Badge variant="outline" className="ml-auto text-xs border-[oklch(0.75_0.15_280)] text-[oklch(0.75_0.15_280)]">
                MBZUAI IFM
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isK2Loading ? (
              <div className="flex items-center gap-3 py-4">
                <Loader2 className="size-5 animate-spin text-[oklch(0.75_0.15_280)]" />
                <p className="text-sm text-muted-foreground">Analyzing with K2 Think V2...</p>
              </div>
            ) : k2Summary ? (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed">{k2Summary.overall_assessment}</p>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Score:</span>
                  <span className="text-lg font-bold">{k2Summary.score}/100</span>
                </div>
                {/* Logical Fallacies */}
                {k2Summary.logical_fallacies && k2Summary.logical_fallacies.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-[oklch(0.75_0.15_45)]">Logical Fallacies Detected</div>
                    {k2Summary.logical_fallacies.map((f, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-lg bg-[oklch(0.75_0.15_45/0.08)] p-3">
                        <AlertTriangle className="size-4 shrink-0 mt-0.5 text-[oklch(0.75_0.15_45)]" />
                        <span className="text-sm">{f}</span>
                      </div>
                    ))}
                  </div>
                )}
                {/* Reasoning Breakdown */}
                {k2Summary.reasoning_breakdown && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-[oklch(0.75_0.15_280)]">Reasoning Breakdown</div>
                    <p className="text-sm leading-relaxed whitespace-pre-line rounded-lg bg-[oklch(0.75_0.15_280/0.05)] p-3">{k2Summary.reasoning_breakdown}</p>
                  </div>
                )}
                {k2Summary.strengths.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-[oklch(0.7_0.18_160)]">Strengths</div>
                    {k2Summary.strengths.map((s, i) => (
                      <div key={i} className="flex items-start gap-2 rounded-lg bg-[oklch(0.7_0.18_160/0.08)] p-3">
                        <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[oklch(0.7_0.18_160)]" />
                        <span className="text-sm">{s}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">K2 Think V2 analysis unavailable. Check your K2 API key.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Argument Flow ────────────────────────────────────────────── */}
      <Card className="mb-6 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="size-5 text-[oklch(0.65_0.15_280)]" />
            Argument Flow
            {isFlowLoading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            {argumentFlow && (
              <Badge variant="outline" className="ml-auto text-xs border-[oklch(0.65_0.15_280)] text-[oklch(0.65_0.15_280)]">
                {argumentFlow.source === "k2" ? "K2 Think V2" : "Gemini"}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isFlowLoading ? (
            <div className="flex items-center gap-3 py-4">
              <Loader2 className="size-5 animate-spin text-[oklch(0.65_0.15_280)]" />
              <p className="text-sm text-muted-foreground">Building argument flow with K2 Think V2…</p>
            </div>
          ) : argumentFlow ? (
            <ArgumentFlow data={argumentFlow} />
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              Argument flow unavailable.
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── Segment-by-Segment Review ──────────────────────────────── */}
      <Card className="mb-6 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-5 text-accent" />
            Segment-by-Segment Feedback
            {isReviewProcessing && (
              <Badge variant="outline" className="ml-auto text-xs">
                <Loader2 className="mr-1 size-3 animate-spin" />
                Reviewing {reviewProgress.current}/{reviewProgress.total}
              </Badge>
            )}
            {!isReviewProcessing && segmentReviews.length > 0 && (
              <Badge variant="outline" className="ml-auto text-xs border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]">
                <CheckCircle2 className="mr-1 size-3" />
                {segmentReviews.length} segments reviewed
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Progress bar */}
          {isReviewProcessing && (
            <div className="mb-4 space-y-2">
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="absolute h-full rounded-full bg-accent transition-all duration-500"
                  style={{
                    width: `${reviewProgress.total > 0 ? (reviewProgress.current / reviewProgress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Analyzing segment {reviewProgress.current} of {reviewProgress.total}…
              </p>
            </div>
          )}

          {segmentReviews.length === 0 && !isReviewProcessing && (
            <p className="text-sm text-muted-foreground text-center py-4">
              No user speech segments to review.
            </p>
          )}

          {/* Segment cards */}
          <div className="space-y-3">
            {segmentReviews.map((review) => {
              const userSegments = results!.transcript.filter((e) => e.speaker === "user")
              const userText = userSegments[review.segment_index]?.text ?? ""
              return (
                <SegmentCard
                  key={review.segment_index}
                  review={review}
                  index={review.segment_index}
                  isExpanded={expandedSegments.has(review.segment_index)}
                  onToggle={() => {
                    setExpandedSegments((prev) => {
                      const next = new Set(prev)
                      if (next.has(review.segment_index)) {
                        next.delete(review.segment_index)
                      } else {
                        next.add(review.segment_index)
                      }
                      return next
                    })
                  }}
                  userText={userText}
                />
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Final Review Summary (with radar + score rings) ───────── */}
      {reviewSummary && (
        <Card className="mb-6 border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-5 text-accent" />
              Detailed Review Summary
              <Badge variant="outline" className="ml-auto text-xs">
                Score: {reviewSummary.overall_score}/100
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-sm leading-relaxed">{reviewSummary.overall_assessment}</p>

            {/* Radar chart + Score rings row */}
            <div className="flex flex-col items-center gap-6 lg:flex-row lg:justify-center">
              <SkillRadar
                skills={reviewSummary.dimensions.map((d) => ({
                  label: d.name.replace("& ", "&\n"),
                  value: d.score,
                  maxValue: 100,
                }))}
                size={260}
              />
              <div className="grid grid-cols-3 gap-4">
                {reviewSummary.dimensions.map((d) => (
                  <ScoreRing
                    key={d.name}
                    value={d.score}
                    label={d.name}
                    color={
                      d.score >= 75
                        ? "oklch(0.7 0.18 160)"
                        : d.score >= 50
                          ? "oklch(0.75 0.15 45)"
                          : "oklch(0.65 0.2 20)"
                    }
                  />
                ))}
              </div>
            </div>

            {/* Dimension feedback */}
            <div className="space-y-3">
              {reviewSummary.dimensions.map((d) => (
                <ScoreBar
                  key={d.name}
                  label={d.name}
                  score={d.score}
                  color={
                    d.score >= 75
                      ? "oklch(0.7 0.18 160)"
                      : d.score >= 50
                        ? "oklch(0.75 0.15 45)"
                        : "oklch(0.65 0.2 20)"
                  }
                />
              ))}
            </div>

            {/* Strengths / Improvements / Recommendations */}
            <div className="grid gap-4 sm:grid-cols-3">
              {reviewSummary.strengths.length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-[oklch(0.7_0.18_160)]">Strengths</div>
                  {reviewSummary.strengths.map((s, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg bg-[oklch(0.7_0.18_160/0.08)] p-2">
                      <CheckCircle2 className="size-3.5 shrink-0 mt-0.5 text-[oklch(0.7_0.18_160)]" />
                      <span className="text-xs">{s}</span>
                    </div>
                  ))}
                </div>
              )}
              {reviewSummary.improvements.length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-accent">Areas to Improve</div>
                  {reviewSummary.improvements.map((s, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg bg-accent/5 p-2">
                      <AlertCircle className="size-3.5 shrink-0 mt-0.5 text-accent" />
                      <span className="text-xs">{s}</span>
                    </div>
                  ))}
                </div>
              )}
              {reviewSummary.recommendations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-[oklch(0.75_0.15_280)]">Recommendations</div>
                  {reviewSummary.recommendations.map((s, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg bg-[oklch(0.75_0.15_280/0.08)] p-2">
                      <TrendingUp className="size-3.5 shrink-0 mt-0.5 text-[oklch(0.75_0.15_280)]" />
                      <span className="text-xs">{s}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        {/* Voice Analytics */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mic className="size-5 text-accent" />
              Voice Analytics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Pacing */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Speaking Pace</span>
                <span className={cn(
                  "font-semibold tabular-nums",
                  results.wordsPerMinute >= 130 && results.wordsPerMinute <= 160
                    ? "text-[oklch(0.7_0.18_160)]"
                    : "text-[oklch(0.75_0.15_45)]"
                )}>
                  {results.wordsPerMinute} WPM
                </span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="absolute h-full bg-[oklch(0.7_0.18_160/0.2)]"
                  style={{ left: "36%", width: "22%" }}
                />
                <div
                  className={cn(
                    "absolute top-0 h-full w-1 rounded-full transition-all duration-700",
                    results.wordsPerMinute >= 130 && results.wordsPerMinute <= 160
                      ? "bg-[oklch(0.7_0.18_160)]"
                      : "bg-[oklch(0.75_0.15_45)]"
                  )}
                  style={{ left: `${Math.min(100, Math.max(0, ((results.wordsPerMinute - 80) / 120) * 100))}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>80</span>
                <span className="text-[oklch(0.7_0.18_160)]">Target: 130–160</span>
                <span>200</span>
              </div>
            </div>

            {/* Emotional analysis */}
            {results.emotions.length > 0 && (
              <div>
                <div className="mb-3 text-sm font-medium">Emotional Profile</div>
                <EmotionIndicator emotions={results.emotions} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Transcript (collapsible) */}
        <Card className="border-border bg-card">
          <CardHeader>
            <button
              onClick={() => setShowTranscript((p) => !p)}
              className="flex w-full items-center justify-between"
            >
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="size-5 text-accent" />
                Debate Transcript
              </CardTitle>
              {showTranscript ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>
          </CardHeader>
          {showTranscript && (
            <CardContent>
              {results.transcript.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground">No transcript recorded.</p>
              ) : (
                <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
                  {results.transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        "rounded-lg p-4",
                        entry.speaker === "user"
                          ? "ml-4 border-l-2 border-accent bg-accent/10"
                          : "mr-4 border-l-2 border-muted-foreground bg-secondary/50"
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium">
                          {entry.speaker === "user" ? "You" : "AI Opponent"}
                        </span>
                        <span className="text-xs text-muted-foreground">{formatTime(entry.timestamp)}</span>
                      </div>
                      <p className="text-sm leading-relaxed">{entry.text}</p>
                      {entry.feedback && (
                        <div className={cn(
                          "mt-3 flex items-start gap-2 rounded-md p-2 text-xs",
                          entry.feedback.type === "good" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                          entry.feedback.type === "suggestion" && "bg-accent/10 text-accent",
                          entry.feedback.type === "warning" && "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]"
                        )}>
                          <Sparkles className="size-4 shrink-0" />
                          <span>{entry.feedback.message}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      </div>
      {summary && (summary.strengths.length > 0 || summary.improvements.length > 0) && (
        <Card className="mt-6 border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-5 text-accent" />
              Quick Tips
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {results.wordsPerMinute > 0 && results.wordsPerMinute < 130 && (
              <div className="rounded-lg bg-secondary/50 p-3">
                <p className="text-sm">
                  <span className="font-medium text-[oklch(0.75_0.15_45)]">Pacing: </span>
                  You spoke at {results.wordsPerMinute} WPM — try to increase your pace toward the 130–160 WPM sweet spot.
                </p>
              </div>
            )}
            {results.wordsPerMinute > 160 && (
              <div className="rounded-lg bg-secondary/50 p-3">
                <p className="text-sm">
                  <span className="font-medium text-[oklch(0.75_0.15_45)]">Pacing: </span>
                  You spoke at {results.wordsPerMinute} WPM — slow down slightly for clarity and emphasis.
                </p>
              </div>
            )}
            <div className="rounded-lg bg-secondary/50 p-3">
              <p className="text-sm">
                <span className="font-medium text-[oklch(0.7_0.18_160)]">Structure: </span>
                Use the SEEC method (Statement, Explanation, Example, Conclusion) to strengthen each argument.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bottom CTA */}
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <Button size="lg" onClick={() => router.push("/debate/ai")}>
          <RotateCcw className="mr-2 size-5" />
          Debate Again
        </Button>
        <Button size="lg" variant="outline" onClick={() => router.push("/dashboard")}>
          Back to Dashboard
        </Button>
      </div>
    </div>
  )
}
