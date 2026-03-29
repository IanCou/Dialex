"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SkillRadar } from "@/components/skill-radar"
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Clock,
  Calendar,
  Target,
  Brain,
  MessageSquare,
  Lightbulb,
  CheckCircle2,
  Volume2,
  Loader2,
} from "lucide-react"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface TranscriptEntry {
  speaker: string
  text: string
  timestamp?: string
}

interface DimensionScore {
  name: string
  score: number
  feedback: string
}

interface SegmentReview {
  segment_index: number
  overall_score: number
  dimensions: DimensionScore[]
  strengths: string[]
  improvements: string[]
  summary: string
}

interface DebateDetail {
  // Always available (lightweight metadata)
  id: string
  topic: string
  side: string
  difficulty: string
  opponent?: string
  score: number
  elo_before?: number
  elo_after?: number
  elo_change?: number
  result: string
  duration_seconds?: number
  date: string
  strengths?: string[]
  improvements?: string[]
  overall_assessment?: string
  // Full data (only if stored)
  transcript?: TranscriptEntry[]
  segment_reviews?: SegmentReview[]
  gemini_summary?: Record<string, unknown>
  k2_summary?: Record<string, unknown>
  argument_flow?: Record<string, unknown>
  emotions?: Array<{ name: string; value: number }>
  wpm?: number
}

function formatDuration(seconds?: number): string {
  if (!seconds) return "--:--"
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })
  } catch {
    return iso
  }
}

export default function DebateDetailPage() {
  const params = useParams()
  const debateId = params.id as string

  const [debate, setDebate] = useState<DebateDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!debateId) return

    // Try localStorage cache first (set by history list page on click)
    const cached = localStorage.getItem(`dialex_history_${debateId}`)
    if (cached) {
      try {
        const parsed = JSON.parse(cached)
        setDebate(parsed)
      } catch { /* ignore */ }
    }

    // Always fetch from API for full data
    fetch(`${API_URL}/api/history/detail/${encodeURIComponent(debateId)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Debate not found")
        return res.json()
      })
      .then((data) => setDebate(data))
      .catch((err) => {
        if (!cached) setError(err.message)
      })
      .finally(() => setLoading(false))
  }, [debateId])

  if (loading && !debate) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="flex items-center justify-center py-32">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  if (error && !debate) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="mb-4 text-2xl font-bold">Debate not found</h1>
          <p className="mb-8 text-muted-foreground">{error}</p>
          <Button asChild>
            <Link href="/history">Back to History</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (!debate) return null

  const eloChange = debate.elo_change ?? 0
  const hasTranscript = debate.transcript && debate.transcript.length > 0
  const hasSegmentReviews = debate.segment_reviews && debate.segment_reviews.length > 0

  // Build skill data from segment reviews if available
  const skillsData: Array<{ label: string; value: number; maxValue: number }> = []
  if (hasSegmentReviews) {
    const dimTotals: Record<string, number[]> = {}
    for (const review of debate.segment_reviews!) {
      for (const dim of review.dimensions || []) {
        if (!dimTotals[dim.name]) dimTotals[dim.name] = []
        dimTotals[dim.name].push(dim.score)
      }
    }
    for (const [name, scores] of Object.entries(dimTotals)) {
      skillsData.push({
        label: name,
        value: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
        maxValue: 100,
      })
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Back Button & Header */}
        <div className="mb-6">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link href="/history">
              <ArrowLeft className="mr-2 size-4" />
              Back to History
            </Link>
          </Button>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold sm:text-3xl">Debate Analysis</h1>
                <Badge variant="outline" className={cn(
                  debate.result === "win" && "border-[oklch(0.7_0.18_160)] bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                  debate.result === "loss" && "border-destructive bg-destructive/10 text-destructive",
                  debate.result === "draw" && "border-muted-foreground bg-muted/10 text-muted-foreground"
                )}>
                  {debate.result === "win" ? "Victory" : debate.result === "loss" ? "Defeat" : "Draw"}
                </Badge>
              </div>
              <p className="mt-2 text-muted-foreground line-clamp-2">{debate.topic}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="size-4" />
                  {formatDate(debate.date)}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="size-4" />
                  {formatDuration(debate.duration_seconds)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Score Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Overall Score</p>
                  <p className="mt-1 text-3xl font-bold">{debate.score}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <Target className="size-6 text-accent" />
                </div>
              </div>
              <Progress value={debate.score} className="mt-4 h-2" />
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">ELO Change</p>
                  <p className={cn(
                    "mt-1 text-3xl font-bold",
                    eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                    eloChange < 0 && "text-destructive"
                  )}>
                    {eloChange > 0 ? "+" : ""}{eloChange}
                  </p>
                </div>
                <div className={cn(
                  "flex size-12 items-center justify-center rounded-full",
                  eloChange >= 0 ? "bg-[oklch(0.7_0.18_160/0.1)]" : "bg-destructive/10"
                )}>
                  {eloChange >= 0 ? (
                    <TrendingUp className="size-6 text-[oklch(0.7_0.18_160)]" />
                  ) : (
                    <TrendingDown className="size-6 text-destructive" />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Opponent</p>
                  <p className="mt-1 text-xl font-bold">{debate.opponent ?? `AI - ${debate.difficulty}`}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                  <Brain className="size-6 text-muted-foreground" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Your Position</p>
                  <p className="mt-1 text-xl font-bold capitalize">{debate.side} the Motion</p>
                </div>
                <Badge variant="outline" className={cn(
                  debate.side === "for"
                    ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                    : "border-destructive text-destructive"
                )}>
                  {debate.side === "for" ? "FOR" : "AGAINST"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="analysis" className="space-y-6">
          <TabsList>
            <TabsTrigger value="analysis">
              <Brain className="mr-2 size-4" />
              Analysis
            </TabsTrigger>
            {hasTranscript && (
              <TabsTrigger value="transcript">
                <MessageSquare className="mr-2 size-4" />
                Transcript
              </TabsTrigger>
            )}
            <TabsTrigger value="suggestions">
              <Lightbulb className="mr-2 size-4" />
              AI Feedback
            </TabsTrigger>
          </TabsList>

          {/* Analysis Tab */}
          <TabsContent value="analysis" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Skill Radar — only if we have segment reviews */}
              {skillsData.length > 0 && (
                <>
                  <Card className="border-border bg-card">
                    <CardHeader>
                      <CardTitle>Skill Breakdown</CardTitle>
                      <CardDescription>Performance across debate dimensions</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <SkillRadar skills={skillsData} size={280} />
                    </CardContent>
                  </Card>

                  <Card className="border-border bg-card">
                    <CardHeader>
                      <CardTitle>Detailed Scores</CardTitle>
                      <CardDescription>Individual dimension ratings</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {skillsData.map(({ label, value }) => (
                        <div key={label} className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">{label}</span>
                            <span className="font-medium">{value}/100</span>
                          </div>
                          <Progress value={value} className="h-2" />
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </>
              )}

              {/* Voice / WPM info if available */}
              {debate.wpm && (
                <Card className="border-border bg-card">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Volume2 className="size-5" />
                      Voice Analysis
                    </CardTitle>
                    <CardDescription>Speaking patterns</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-lg bg-secondary/50 p-4">
                        <div className="text-2xl font-bold">{debate.wpm}</div>
                        <div className="text-sm text-muted-foreground">Avg WPM</div>
                      </div>
                      <div className="rounded-lg bg-secondary/50 p-4">
                        <div className="text-2xl font-bold">{formatDuration(debate.duration_seconds)}</div>
                        <div className="text-sm text-muted-foreground">Duration</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Emotions if available */}
              {debate.emotions && debate.emotions.length > 0 && (
                <Card className="border-border bg-card">
                  <CardHeader>
                    <CardTitle>Emotional Profile</CardTitle>
                    <CardDescription>Detected emotions during the debate</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {debate.emotions.map((emotion) => (
                      <div key={emotion.name} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground capitalize">{emotion.name}</span>
                          <span>{Math.round(emotion.value)}%</span>
                        </div>
                        <Progress value={emotion.value} className="h-2" />
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* No detailed analysis fallback */}
              {skillsData.length === 0 && !debate.wpm && (
                <Card className="border-border bg-card lg:col-span-2">
                  <CardContent className="p-12 text-center text-muted-foreground">
                    <Brain className="mx-auto mb-4 size-12 opacity-50" />
                    <p className="text-lg font-medium">No detailed analysis available</p>
                    <p className="text-sm">This debate was saved before detailed review data was captured.</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Segment-by-segment reviews if available */}
            {hasSegmentReviews && (
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Segment Reviews</CardTitle>
                  <CardDescription>AI feedback on each part of your speech</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {debate.segment_reviews!.map((review, idx) => (
                    <div key={idx} className="rounded-lg border border-border p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-medium">Segment {review.segment_index + 1}</span>
                        <Badge variant="outline">{review.overall_score}/100</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{review.summary}</p>
                      {review.strengths.length > 0 && (
                        <div className="mt-2">
                          {review.strengths.map((s, i) => (
                            <p key={i} className="text-xs text-[oklch(0.7_0.18_160)]">+ {s}</p>
                          ))}
                        </div>
                      )}
                      {review.improvements.length > 0 && (
                        <div className="mt-1">
                          {review.improvements.map((s, i) => (
                            <p key={i} className="text-xs text-[oklch(0.75_0.15_45)]">- {s}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Transcript Tab */}
          {hasTranscript && (
            <TabsContent value="transcript">
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Full Transcript</CardTitle>
                  <CardDescription>Complete debate conversation</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {debate.transcript!.map((entry, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "rounded-lg p-4",
                          entry.speaker === "user"
                            ? "ml-4 border-l-2 border-accent bg-accent/5"
                            : "mr-4 border-l-2 border-muted-foreground bg-secondary/30"
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-sm font-medium">
                            {entry.speaker === "user" ? "You" : "AI Opponent"}
                          </span>
                          {entry.timestamp && (
                            <span className="text-xs text-muted-foreground">{entry.timestamp}</span>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed">{entry.text}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* AI Suggestions Tab */}
          <TabsContent value="suggestions">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Strengths */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-[oklch(0.7_0.18_160)]">
                    <CheckCircle2 className="size-5" />
                    Strengths
                  </CardTitle>
                  <CardDescription>What you did well</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(debate.strengths && debate.strengths.length > 0) ? (
                    debate.strengths.map((s, i) => (
                      <div key={i} className="rounded-lg bg-[oklch(0.7_0.18_160/0.05)] p-4">
                        <p className="text-sm text-[oklch(0.7_0.18_160)]">{s}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No strengths data available.</p>
                  )}
                </CardContent>
              </Card>

              {/* Areas for Improvement */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-[oklch(0.75_0.15_45)]">
                    <Lightbulb className="size-5" />
                    Areas to Improve
                  </CardTitle>
                  <CardDescription>Focus areas for next time</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(debate.improvements && debate.improvements.length > 0) ? (
                    debate.improvements.map((s, i) => (
                      <div key={i} className="rounded-lg bg-[oklch(0.75_0.15_45/0.05)] p-4">
                        <p className="text-sm text-[oklch(0.75_0.15_45)]">{s}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No improvement data available.</p>
                  )}
                </CardContent>
              </Card>

              {/* Overall Assessment */}
              {debate.overall_assessment && (
                <Card className="border-border bg-card lg:col-span-2">
                  <CardHeader>
                    <CardTitle>Overall Assessment</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted-foreground">{debate.overall_assessment}</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
