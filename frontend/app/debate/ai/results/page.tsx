"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EmotionIndicator } from "@/components/emotion-indicator"
import { SkillRadar } from "@/components/skill-radar"
import {
  useReview,
  type SegmentReview,
  type SegmentScores,
} from "@/hooks/use-review"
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
  ChevronDown,
  ChevronUp,
  BookOpen,
  Video,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { getBackendUrl } from "@/lib/config"

const BACKEND_URL = getBackendUrl()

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
  topic: string
  side: "for" | "against"
  difficulty: string
  durationSeconds: number
  wordsPerMinute: number
  emotions: Emotion[]
  transcript: TranscriptEntry[]
  debateId?: string
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

const SCORE_LABELS: (keyof SegmentScores)[] = [
  "argumentation",
  "rebuttals",
  "clarity",
  "evidence",
  "delivery",
  "structure",
]

const SCORE_COLORS: Record<string, string> = {
  argumentation: "oklch(0.7 0.18 160)",
  rebuttals: "oklch(0.7 0.15 250)",
  clarity: "oklch(0.75 0.15 45)",
  evidence: "oklch(0.7 0.18 300)",
  delivery: "oklch(0.7 0.15 200)",
  structure: "oklch(0.75 0.12 100)",
}

function ScoreRing({
  value,
  label,
  color,
}: {
  value: number | null
  label: string
  color: string
}) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const dash = value != null ? (value / 100) * circumference : 0

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative size-24">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 96 96">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            className="text-secondary"
          />
          {value != null && (
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="6"
              strokeDasharray={`${dash} ${circumference}`}
              strokeLinecap="round"
              className="transition-all duration-1000"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold tabular-nums">
            {value != null ? Math.round(value) : "N/A"}
          </span>
        </div>
      </div>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  )
}

function ScoreBar({
  label,
  value,
  color,
}: {
  label: string
  value: number | null
  color: string
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground capitalize">{label}</span>
        <span className="font-medium tabular-nums">
          {value != null ? Math.round(value) : "N/A"}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-secondary">
        {value != null && (
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${value}%`,
              backgroundColor: color,
            }}
          />
        )}
      </div>
    </div>
  )
}

function SegmentCard({
  review,
  isExpanded,
  onToggle,
}: {
  review: SegmentReview
  isExpanded: boolean
  onToggle: () => void
}) {
  return (
    <Card className="border-border bg-card">
      <button
        onClick={onToggle}
        className="w-full text-left"
        disabled={review.status === "pending"}
      >
        <CardHeader className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {review.status === "pending" && (
                <div className="size-6 rounded-full bg-secondary flex items-center justify-center">
                  <Clock className="size-3 text-muted-foreground" />
                </div>
              )}
              {review.status === "loading" && (
                <div className="size-6 rounded-full bg-accent/10 flex items-center justify-center">
                  <Loader2 className="size-3 animate-spin text-accent" />
                </div>
              )}
              {review.status === "done" && (
                <div className="size-6 rounded-full bg-[oklch(0.7_0.18_160/0.1)] flex items-center justify-center">
                  <CheckCircle2 className="size-3 text-[oklch(0.7_0.18_160)]" />
                </div>
              )}
              {review.status === "error" && (
                <div className="size-6 rounded-full bg-destructive/10 flex items-center justify-center">
                  <AlertCircle className="size-3 text-destructive" />
                </div>
              )}
              <div>
                <CardTitle className="text-sm">
                  Segment {review.segmentIndex + 1}
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  {formatTime(review.timestamp)}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {review.status === "done" && review.scores && (
                <div className="hidden sm:flex items-center gap-1.5">
                  {SCORE_LABELS.map((key) => {
                    const val = review.scores[key]
                    if (val == null) return null
                    return (
                      <Badge
                        key={key}
                        variant="outline"
                        className="text-[10px] px-1.5 py-0"
                      >
                        {key.slice(0, 3).toUpperCase()} {Math.round(val)}
                      </Badge>
                    )
                  })}
                </div>
              )}
              {review.status !== "pending" && (
                isExpanded ? (
                  <ChevronUp className="size-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-4 text-muted-foreground" />
                )
              )}
            </div>
          </div>
        </CardHeader>
      </button>

      {isExpanded && review.status === "loading" && (
        <CardContent className="pt-0 pb-4">
          <div className="flex items-center gap-3 py-4">
            <Loader2 className="size-5 animate-spin text-accent" />
            <p className="text-sm text-muted-foreground">
              Analyzing this segment...
            </p>
          </div>
        </CardContent>
      )}

      {isExpanded && review.status === "done" && (
        <CardContent className="pt-0 pb-4 space-y-4">
          {/* User's speech */}
          <div className="rounded-lg border border-border bg-secondary/30 p-3">
            <div className="text-xs font-medium text-muted-foreground mb-1">
              Your Speech
            </div>
            <p className="text-sm leading-relaxed">{review.text}</p>
          </div>

          {/* AI Feedback */}
          <div className="space-y-2">
            <div className="text-xs font-medium flex items-center gap-1.5">
              <Sparkles className="size-3 text-accent" />
              Feedback
            </div>
            <div className="rounded-lg bg-accent/5 p-3">
              <p className="text-sm leading-relaxed whitespace-pre-line">
                {review.feedback}
              </p>
            </div>
          </div>

          {/* Scores */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {SCORE_LABELS.map((key) => (
              <ScoreBar
                key={key}
                label={key}
                value={review.scores[key]}
                color={SCORE_COLORS[key]}
              />
            ))}
          </div>

          {/* RAG Context */}
          {review.ragContext.length > 0 && (
            <details className="group">
              <summary className="text-xs font-medium text-muted-foreground cursor-pointer flex items-center gap-1.5 hover:text-foreground">
                <BookOpen className="size-3" />
                Evidence Used ({review.ragContext.length})
              </summary>
              <div className="mt-2 space-y-2">
                {review.ragContext.map((ctx, i) => (
                  <div
                    key={i}
                    className="rounded border border-border bg-secondary/20 p-2 text-xs leading-relaxed"
                  >
                    {ctx}
                  </div>
                ))}
              </div>
            </details>
          )}
        </CardContent>
      )}

      {isExpanded && review.status === "error" && (
        <CardContent className="pt-0 pb-4">
          <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            Failed to analyze this segment. Check backend connection.
          </div>
        </CardContent>
      )}
    </Card>
  )
}

export default function DebateResultsPage() {
  const router = useRouter()
  const [results, setResults] = useState<DebateResults | null>(null)
  const [mounted, setMounted] = useState(false)
  const [expandedSegments, setExpandedSegments] = useState<Set<number>>(
    new Set()
  )
  const [showTranscript, setShowTranscript] = useState(false)
  const reviewStartedRef = useRef(false)

  const {
    segmentReviews,
    finalSummary,
    isProcessing,
    progress,
    startReview,
  } = useReview()

  useEffect(() => {
    setMounted(true)
    try {
      const raw = localStorage.getItem("dialex_debate_results")
      if (raw) {
        const parsed = JSON.parse(raw) as DebateResults
        setResults(parsed)
      }
    } catch {
      // malformed data
    }
  }, [])

  // Start review once results are loaded
  useEffect(() => {
    if (results && !reviewStartedRef.current) {
      reviewStartedRef.current = true
      startReview(results)
    }
  }, [results, startReview])

  // Auto-expand segments as they finish
  useEffect(() => {
    const latestDone = segmentReviews.findIndex(
      (s) => s.status === "loading" || s.status === "done"
    )
    if (latestDone >= 0) {
      // Expand the most recently completed one
      const lastDone = [...segmentReviews]
        .reverse()
        .find((s) => s.status === "done")
      if (lastDone) {
        setExpandedSegments((prev) => {
          const next = new Set(prev)
          next.add(lastDone.segmentIndex)
          return next
        })
      }
    }
  }, [segmentReviews])

  const toggleSegment = (index: number) => {
    setExpandedSegments((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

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

  const userTurns = results.transcript.filter(
    (e) => e.speaker === "user"
  ).length

  // Build radar data from final scores
  const radarSkills = finalSummary
    ? SCORE_LABELS.filter((k) => finalSummary.finalScores[k] != null).map(
        (k) => ({
          label: k.charAt(0).toUpperCase() + k.slice(1),
          value: finalSummary.finalScores[k] ?? 0,
          maxValue: 100,
        })
      )
    : []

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
          <h1 className="text-3xl font-bold">Debate Review</h1>
          <p className="mt-1 text-muted-foreground">
            Detailed feedback for each segment of your debate
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {results.debateId && (
            <Button
              variant="outline"
              className="gap-2 border-accent/40 text-accent hover:bg-accent/10 hover:border-accent transition-all hover:scale-105 shadow-sm"
              onClick={() => router.push(`/debate/${results.debateId}/review`)}
            >
              <Video className="size-5" />
              View Video Analytics
            </Button>
          )}
          <Button onClick={() => router.push("/debate/ai")} className="shrink-0">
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
              <div className="text-xs font-medium text-muted-foreground">
                Topic
              </div>
              <div className="mt-1 font-medium">{results.topic}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge
                variant="outline"
                className={cn(
                  results.side === "for"
                    ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                    : "border-destructive text-destructive"
                )}
              >
                {results.side === "for" ? "For" : "Against"}
              </Badge>
              <Badge variant="outline">
                {results.difficulty.charAt(0).toUpperCase() +
                  results.difficulty.slice(1)}
              </Badge>
              <div className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
                <Clock className="size-3.5 text-muted-foreground" />
                <span className="font-mono font-medium">
                  {formatTime(results.durationSeconds)}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick stats */}
      <div className="mb-6">
        <Card className="border-border bg-card">
          <CardContent className="grid grid-cols-3 divide-x divide-border p-0">
            {[
              {
                label: "Words Spoken",
                value: totalWords.toString(),
                icon: <Mic className="size-5" />,
              },
              {
                label: "Avg WPM",
                value: results.wordsPerMinute.toString(),
                icon: <Activity className="size-5" />,
              },
              {
                label: "Turns Taken",
                value: userTurns.toString(),
                icon: <MessageSquare className="size-5" />,
              },
            ].map(({ label, value, icon }) => (
              <div
                key={label}
                className="flex flex-col items-center justify-center gap-1 p-6 text-center"
              >
                <div className="text-muted-foreground">{icon}</div>
                <div className="text-2xl font-bold tabular-nums">{value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Progress bar */}
      {isProcessing && (
        <div className="mb-6 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-accent" />
              Analyzing segments...
            </span>
            <span className="font-mono text-muted-foreground">
              {progress.completed}/{progress.total}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{
                width:
                  progress.total > 0
                    ? `${(progress.completed / progress.total) * 100}%`
                    : "0%",
              }}
            />
          </div>
        </div>
      )}

      {/* Segment-by-segment review */}
      <div className="mb-6">
        <h2 className="mb-4 text-lg font-semibold flex items-center gap-2">
          <Sparkles className="size-5 text-accent" />
          Segment Feedback
        </h2>
        <div className="space-y-3">
          {segmentReviews.map((review) => (
            <SegmentCard
              key={review.segmentIndex}
              review={review}
              isExpanded={expandedSegments.has(review.segmentIndex)}
              onToggle={() => toggleSegment(review.segmentIndex)}
            />
          ))}
          {segmentReviews.length === 0 && !isProcessing && (
            <Card className="border-border bg-card">
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  No user speech segments found in this debate.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Final Summary — appears when all segments are processed */}
      {finalSummary && (
        <Card className="mb-6 border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-5 text-accent" />
              Overall Debate Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Overall score + radar */}
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="flex flex-col items-center justify-center">
                <ScoreRing
                  value={finalSummary.overallScore}
                  label="Overall Score"
                  color={
                    finalSummary.overallScore >= 75
                      ? "oklch(0.7 0.18 160)"
                      : finalSummary.overallScore >= 50
                        ? "oklch(0.75 0.15 45)"
                        : "oklch(0.65 0.2 20)"
                  }
                />
              </div>
              {radarSkills.length >= 3 && (
                <div className="flex items-center justify-center">
                  <SkillRadar skills={radarSkills} size={250} />
                </div>
              )}
            </div>

            {/* Individual dimension scores */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {SCORE_LABELS.map((key) => (
                <ScoreRing
                  key={key}
                  value={finalSummary.finalScores[key]}
                  label={key.charAt(0).toUpperCase() + key.slice(1)}
                  color={SCORE_COLORS[key]}
                />
              ))}
            </div>

            {/* Overall assessment */}
            <p className="text-sm leading-relaxed">
              {finalSummary.overallAssessment}
            </p>

            {/* Strengths */}
            {finalSummary.strengths.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium text-[oklch(0.7_0.18_160)]">
                  Strengths
                </div>
                {finalSummary.strengths.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-lg bg-[oklch(0.7_0.18_160/0.08)] p-3"
                  >
                    <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-[oklch(0.7_0.18_160)]" />
                    <span className="text-sm">{s}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Improvements */}
            {finalSummary.improvements.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium text-accent">
                  Areas for Improvement
                </div>
                {finalSummary.improvements.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-lg bg-accent/5 p-3"
                  >
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-accent" />
                    <span className="text-sm">{s}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Voice Analytics & Emotion Profile */}
      <div className="grid gap-6 lg:grid-cols-2 mb-6">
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
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    results.wordsPerMinute >= 130 &&
                      results.wordsPerMinute <= 160
                      ? "text-[oklch(0.7_0.18_160)]"
                      : "text-[oklch(0.75_0.15_45)]"
                  )}
                >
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
                    results.wordsPerMinute >= 130 &&
                      results.wordsPerMinute <= 160
                      ? "bg-[oklch(0.7_0.18_160)]"
                      : "bg-[oklch(0.75_0.15_45)]"
                  )}
                  style={{
                    left: `${Math.min(100, Math.max(0, ((results.wordsPerMinute - 80) / 120) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>80</span>
                <span className="text-[oklch(0.7_0.18_160)]">
                  Target: 130-160
                </span>
                <span>200</span>
              </div>
            </div>

            {/* Emotional analysis */}
            {results.emotions.length > 0 && (
              <div>
                <div className="mb-3 text-sm font-medium">
                  Emotional Profile
                </div>
                <EmotionIndicator emotions={results.emotions} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Full Transcript (collapsible) */}
        <Card className="border-border bg-card">
          <CardHeader>
            <button
              onClick={() => setShowTranscript((p) => !p)}
              className="flex w-full items-center justify-between"
            >
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="size-5 text-accent" />
                Full Transcript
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
                <p className="text-center text-sm text-muted-foreground">
                  No transcript recorded.
                </p>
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
                        <span className="text-xs text-muted-foreground">
                          {formatTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed">{entry.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          )}
        </Card>
      </div>

      {/* Bottom CTA */}
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        {results.debateId && (
          <Button
            size="lg"
            variant="outline"
            className="gap-2 border-accent text-accent hover:bg-accent hover:text-accent-foreground transition-all hover:scale-105 shadow-lg shadow-accent/10"
            onClick={() => router.push(`/debate/${results.debateId}/review`)}
          >
            <Video className="size-5" />
            View Video Analytics
          </Button>
        )}
        <Button size="lg" onClick={() => router.push("/debate/ai")}>
          <RotateCcw className="mr-2 size-5" />
          Debate Again
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => router.push("/dashboard")}
        >
          Back to Dashboard
        </Button>
      </div>
    </div>
  )
}
