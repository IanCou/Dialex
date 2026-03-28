"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { useTranscription } from "@/hooks/use-transcription"
import { useDebateAI } from "@/hooks/use-debate-ai"
import { useRAG } from "@/hooks/use-rag"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { VideoFeed, VisualAnalysis } from "@/components/video-feed"
import { AudioWaveform } from "@/components/audio-waveform"
import {
  Mic,
  MicOff,
  Play,
  Pause,
  RotateCcw,
  Settings,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Clock,
  ChevronDown,
  Sparkles,
  Flag,
  Search,
  BookOpen,
  AlertTriangle,
  X,
  Loader2,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const topics = [
  "Artificial Intelligence should be strictly regulated by governments",
  "Universal Basic Income is necessary in the age of automation",
  "Social media does more harm than good to society",
  "Space exploration should be prioritized over solving Earth problems",
  "Cryptocurrencies should replace traditional currencies",
]

const difficulties = [
  { value: "easy", label: "Easy", description: "Basic arguments, slower pace" },
  { value: "medium", label: "Medium", description: "Balanced debate experience" },
  { value: "hard", label: "Hard", description: "Complex arguments, interruptions" },
  { value: "expert", label: "Expert", description: "Championship level AI" },
]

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

export default function AIDebatePage() {
  const router = useRouter()

  const [isDebating, setIsDebating] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [difficulty, setDifficulty] = useState("medium")
  const [currentTopic, setCurrentTopic] = useState(topics[0])
  const [elapsedTime, setElapsedTime] = useState(0)
  const [userSide, setUserSide] = useState<"for" | "against">("for")

  // Analysis states
  const [wordsPerMinute, setWordsPerMinute] = useState(145)
  const [emotions, setEmotions] = useState([
    { name: "Confidence", value: 72, color: "oklch(0.7 0.18 160)" },
    { name: "Conviction", value: 65, color: "oklch(0.65 0.2 280)" },
    { name: "Calmness", value: 80, color: "oklch(0.7 0.2 200)" },
    { name: "Engagement", value: 58, color: "oklch(0.75 0.15 45)" },
  ])

  // Video / visual analysis (accumulated silently, shown after debate)
  const liveVisualRef = useRef<VisualAnalysis | null>(null)

  // RAG search
  const [ragQuery, setRagQuery] = useState("")
  const {
    results: ragResults,
    isSearching: ragSearching,
    search: ragSearch,
    seed: ragSeed,
  } = useRAG()

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])

  const elapsedTimeRef = useRef(elapsedTime)
  useEffect(() => {
    elapsedTimeRef.current = elapsedTime
  }, [elapsedTime])

  // Debate AI integration (Gemini tips + intervention monitor)
  const {
    tips: aiTips,
    lastFeedback,
    isAnalyzing,
    intervention,
    analyze,
    updateTranscript,
    startMonitoring,
    stopMonitoring,
    dismissIntervention,
  } = useDebateAI({
    topic: currentTopic,
    userSide,
  })

  // Keep the intervention monitor's transcript ref in sync
  useEffect(() => {
    updateTranscript(
      transcript.map((e) => ({
        speaker: e.speaker,
        text: e.text,
        timestamp: e.timestamp,
      })),
    )
  }, [transcript, updateTranscript])

  // Transcription (ElevenLabs via backend)
  const {
    interimText,
    error: transcriptionError,
    startRecording,
    stopRecording,
  } = useTranscription({
    onFinalTranscript: (text) => {
      setTranscript((prev) => {
        const updated = [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "user" as const,
            text,
            timestamp: elapsedTimeRef.current,
          },
        ]
        // Trigger Gemini analysis
        analyze(
          updated.map((e) => ({
            speaker: e.speaker,
            text: e.text,
            timestamp: e.timestamp,
          })),
        )
        return updated
      })
    },
  })

  // Apply Gemini feedback to the last user transcript entry
  useEffect(() => {
    if (!lastFeedback) return
    setTranscript((prev) => {
      const copy = [...prev]
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].speaker === "user" && !copy[i].feedback) {
          copy[i] = { ...copy[i], feedback: lastFeedback }
          break
        }
      }
      return copy
    })
  }, [lastFeedback])

  // Timer
  useEffect(() => {
    if (isDebating && !isPaused) {
      const interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1)
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [isDebating, isPaused])

  // Simulate voice analysis updates when speaking
  useEffect(() => {
    if (isSpeaking) {
      const interval = setInterval(() => {
        setWordsPerMinute(130 + Math.floor(Math.random() * 40))
        setEmotions((prev) =>
          prev.map((e) => ({
            ...e,
            value: Math.max(30, Math.min(95, e.value + (Math.random() - 0.5) * 10)),
          })),
        )
      }, 2000)
      return () => clearInterval(interval)
    }
  }, [isSpeaking])

  const handleVisualAnalysis = useCallback((analysis: VisualAnalysis) => {
    liveVisualRef.current = analysis
  }, [])

  // Auto-scroll transcript
  const transcriptEndRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [transcript, interimText])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const handleStartDebate = useCallback(() => {
    setIsDebating(true)
    setElapsedTime(0)
    setTranscript([
      {
        id: 1,
        speaker: "ai",
        text: `Welcome to the debate. The topic is: "${currentTopic}". You are arguing ${userSide.toUpperCase()} this motion. Please begin your opening statement.`,
        timestamp: 0,
      },
    ])
    ragSeed()
    startMonitoring()
  }, [currentTopic, userSide, ragSeed, startMonitoring])

  const handleToggleSpeaking = useCallback(async () => {
    if (!isSpeaking) {
      setIsSpeaking(true)
      await startRecording()
    } else {
      setIsSpeaking(false)
      stopRecording()
    }
  }, [isSpeaking, startRecording, stopRecording])

  const handleEndDebate = useCallback(() => {
    stopRecording()
    stopMonitoring()
    setIsSpeaking(false)
    setIsFinished(true)
  }, [stopRecording, stopMonitoring])

  const handleGoToResults = useCallback(() => {
    const results = {
      topic: currentTopic,
      side: userSide,
      difficulty,
      durationSeconds: elapsedTime,
      wordsPerMinute,
      emotions,
      transcript,
      visualAnalysis: liveVisualRef.current,
    }
    localStorage.setItem("dialex_debate_results", JSON.stringify(results))
    router.push("/debate/ai/results")
  }, [currentTopic, userSide, difficulty, elapsedTime, wordsPerMinute, emotions, transcript, router])

  const handleRagSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      ragSearch(ragQuery, currentTopic)
    },
    [ragQuery, ragSearch, currentTopic],
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Intervention Alert (POO / POI) */}
      {intervention && (
        <div className="fixed left-1/2 top-6 z-50 w-full max-w-lg -translate-x-1/2 animate-in slide-in-from-top-4 fade-in duration-300">
          <div
            className={cn(
              "flex items-start gap-3 rounded-xl border-2 p-4 shadow-2xl backdrop-blur-sm",
              intervention.alert_type === "poo"
                ? "border-destructive/60 bg-destructive/10"
                : "border-[oklch(0.75_0.15_45)]/60 bg-[oklch(0.75_0.15_45)]/10",
            )}
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 size-6 shrink-0",
                intervention.alert_type === "poo"
                  ? "text-destructive"
                  : "text-[oklch(0.75_0.15_45)]",
              )}
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-bold">
                  {intervention.alert_type === "poo"
                    ? "Point of Order!"
                    : "Point of Information!"}
                </span>
                <Badge
                  variant="outline"
                  className={
                    intervention.alert_type === "poo"
                      ? "border-destructive text-destructive"
                      : "border-[oklch(0.75_0.15_45)] text-[oklch(0.75_0.15_45)]"
                  }
                >
                  {intervention.alert_type.toUpperCase()}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{intervention.reason}</p>
              <p className="mt-2 text-sm font-medium">{intervention.suggestion}</p>
            </div>
            <Button variant="ghost" size="icon" className="shrink-0" onClick={dismissIntervention}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI Debate Arena</h1>
          <p className="text-muted-foreground">Practice and improve with our adaptive AI</p>
        </div>
        <div className="flex items-center gap-3">
          {isDebating && (
            <div className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2">
              <Clock className="size-4 text-muted-foreground" />
              <span className="font-mono font-medium">{formatTime(elapsedTime)}</span>
            </div>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Settings className="mr-2 size-4" />
                {difficulties.find((d) => d.value === difficulty)?.label}
                <ChevronDown className="ml-2 size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {difficulties.map((d) => (
                <DropdownMenuItem
                  key={d.value}
                  onClick={() => setDifficulty(d.value)}
                  className={cn(difficulty === d.value && "bg-secondary")}
                >
                  <div>
                    <div className="font-medium">{d.label}</div>
                    <div className="text-xs text-muted-foreground">{d.description}</div>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Pre-debate Setup */}
      {!isDebating && (
        <Card className="mb-6 border-border bg-card">
          <CardHeader>
            <CardTitle>Debate Setup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3">
              <label className="text-sm font-medium">Select Topic</label>
              <div className="grid gap-2">
                {topics.map((topic) => (
                  <button
                    key={topic}
                    onClick={() => setCurrentTopic(topic)}
                    className={cn(
                      "rounded-lg border border-border p-4 text-left transition-colors",
                      currentTopic === topic
                        ? "border-accent bg-accent/10"
                        : "hover:bg-secondary/50",
                    )}
                  >
                    <span className="text-sm">{topic}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium">Choose Your Side</label>
              <div className="flex gap-3">
                <Button
                  variant={userSide === "for" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => setUserSide("for")}
                >
                  <CheckCircle2 className="mr-2 size-4" />
                  For the Motion
                </Button>
                <Button
                  variant={userSide === "against" ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => setUserSide("against")}
                >
                  <AlertCircle className="mr-2 size-4" />
                  Against the Motion
                </Button>
              </div>
            </div>

            <Button size="lg" className="w-full" onClick={handleStartDebate}>
              <Play className="mr-2 size-5" />
              Start Debate
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Main Debate Interface — Active: 2-column (video 2/3 + transcript 1/3) */}
      {isDebating && !isFinished && (
        <div className="grid gap-6 lg:grid-cols-3 lg:h-[calc(100vh-10rem)]">
          {/* Left: Video + Waveform + Controls (spans 2 cols = 2/3 width) */}
          <div className="lg:col-span-2 flex flex-col gap-3 overflow-hidden h-full max-h-[calc(100vh-9rem)]">
            {/* Topic Banner */}
            <Card className="border-border bg-card shrink-0">
              <CardContent className="p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">Current Topic</div>
                    <div className="mt-0.5 font-medium text-sm">{currentTopic}</div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      userSide === "for"
                        ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                        : "border-destructive text-destructive",
                    )}
                  >
                    {userSide === "for" ? "For" : "Against"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Video Feed */}
            <Card className="border-border bg-card overflow-hidden flex-1 min-h-[250px]">
              <CardContent className="p-0 h-full">
                <div className="relative h-full w-full">
                  <VideoFeed
                    isActive={isDebating}
                    onAnalysis={handleVisualAnalysis}
                    className="absolute inset-0 size-full object-cover"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Waveform & Controls */}
            <Card className="border-border bg-card shrink-0">
              <CardContent className="p-2 flex flex-col gap-2">
                <div className="h-4">
                  <AudioWaveform isActive={isSpeaking} />
                </div>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10"
                    onClick={handleEndDebate}
                    title="End Debate"
                  >
                    <RotateCcw className="size-4" />
                  </Button>
                  <Button
                    size="lg"
                    className={cn(
                      "size-14 rounded-full",
                      isSpeaking && "bg-destructive hover:bg-destructive/90",
                    )}
                    onClick={handleToggleSpeaking}
                  >
                    {isSpeaking ? <MicOff className="size-5" /> : <Mic className="size-5" />}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10"
                    onClick={() => setIsPaused(!isPaused)}
                  >
                    {isPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
                  </Button>
                </div>
                <Button variant="destructive" className="w-full shrink-0 h-9" onClick={handleEndDebate}>
                  <Flag className="mr-2 size-4" />
                  End Debate
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right: Transcript (1/3 width) */}
          <Card className="border-border bg-card flex flex-col overflow-hidden h-full max-h-[calc(100vh-10rem)]">
            <CardHeader className="py-4 shrink-0">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageSquare className="size-5" />
                  Live Transcript
                </CardTitle>
                <Badge variant="outline" className="animate-pulse-live">
                  <div className="mr-2 size-2 rounded-full bg-[oklch(0.7_0.18_160)]" />
                  Live
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto p-4 pt-0 space-y-4">
              {transcriptionError && (
                <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  {transcriptionError}
                </div>
              )}
              {transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "rounded-lg p-3 sm:p-4",
                    entry.speaker === "user"
                      ? "ml-4 sm:ml-8 bg-accent/10 border-l-2 border-accent"
                      : "mr-4 sm:mr-8 bg-secondary/50 border-l-2 border-muted-foreground",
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
              {/* Interim transcript while speaking */}
              {interimText && (
                <div className="ml-4 sm:ml-8 rounded-lg border-l-2 border-accent/50 bg-accent/5 p-3 opacity-70">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-xs font-medium">You</span>
                    <span className="text-xs italic text-muted-foreground">(speaking...)</span>
                  </div>
                  <p className="text-sm leading-relaxed">{interimText}</p>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Post-Debate Review — shows AI Tips, Evidence Search + Transcript */}
      {isDebating && isFinished && (
        <div className="space-y-6">
          {/* Finished banner */}
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-full bg-accent/10">
                    <CheckCircle2 className="size-5 text-accent" />
                  </div>
                  <div>
                    <h2 className="font-semibold">Round Finished</h2>
                    <p className="text-sm text-muted-foreground">
                      Duration: {formatTime(elapsedTime)} &middot; Review your AI tips and search for evidence below
                    </p>
                  </div>
                </div>
                <Button onClick={handleGoToResults}>
                  View Full Results
                  <ChevronDown className="ml-2 size-4 -rotate-90" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-3 lg:h-[calc(100vh-16rem)]">
            {/* Transcript (scrollable) */}
            <Card className="border-border bg-card flex flex-col overflow-hidden h-full max-h-[calc(100vh-16rem)]">
              <CardHeader className="py-4 shrink-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageSquare className="size-5" />
                  Transcript
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto p-4 pt-0 space-y-4">
                {transcript.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      "rounded-lg p-3 sm:p-4",
                      entry.speaker === "user"
                        ? "ml-4 sm:ml-8 bg-accent/10 border-l-2 border-accent"
                        : "mr-4 sm:mr-8 bg-secondary/50 border-l-2 border-muted-foreground",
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
                    {entry.feedback && (
                      <div
                        className={cn(
                          "mt-3 flex items-start gap-2 rounded-md p-2 text-xs",
                          entry.feedback.type === "good" &&
                            "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                          entry.feedback.type === "suggestion" && "bg-accent/10 text-accent",
                          entry.feedback.type === "warning" &&
                            "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]",
                        )}
                      >
                        <Sparkles className="size-4 shrink-0" />
                        <span>{entry.feedback.message}</span>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* AI Tips */}
            <Card className="border-border bg-card flex flex-col overflow-hidden h-full max-h-[calc(100vh-16rem)]">
              <CardHeader className="py-4 shrink-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="size-5 text-accent" />
                  AI Tips
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto space-y-3 pt-0">
                {aiTips.length > 0 ? (
                  aiTips.map((tip, i) => (
                    <div key={i} className="rounded-lg bg-secondary/50 p-3">
                      <p className="text-sm">
                        <span
                          className={cn(
                            "font-medium",
                            tip.type === "good" && "text-[oklch(0.7_0.18_160)]",
                            tip.type === "suggestion" && "text-accent",
                            tip.type === "warning" && "text-[oklch(0.75_0.15_45)]",
                          )}
                        >
                          {tip.type === "good"
                            ? "Well done: "
                            : tip.type === "suggestion"
                              ? "Try this: "
                              : "Watch out: "}
                        </span>
                        {tip.message}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg bg-secondary/50 p-3">
                    <p className="text-sm text-muted-foreground">
                      No tips were generated during this round.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Evidence Search */}
            <Card className="border-border bg-card flex flex-col overflow-hidden h-full max-h-[calc(100vh-16rem)]">
              <CardHeader className="py-4 shrink-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="size-5 text-accent" />
                  Evidence Search
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto space-y-3 pt-0">
                <form onSubmit={handleRagSearch} className="flex gap-2">
                  <Input
                    placeholder="Search for evidence..."
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    className="flex-1"
                  />
                  <Button type="submit" size="icon" variant="outline" disabled={ragSearching}>
                    {ragSearching ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Search className="size-4" />
                    )}
                  </Button>
                </form>
                {ragResults.length > 0 ? (
                  <div className="space-y-2">
                    {ragResults.map((result, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-border bg-secondary/30 p-3"
                      >
                        <p className="text-xs leading-relaxed">{result.text}</p>
                        <div className="mt-2 flex items-center justify-between">
                          {result.source && (
                            <span className="text-[10px] text-muted-foreground">
                              Source: {result.source}
                            </span>
                          )}
                          {result.relevance != null && (
                            <Badge variant="outline" className="text-[10px]">
                              {Math.round(result.relevance * 100)}% match
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Search for statistics, evidence, and facts to strengthen your next round.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
