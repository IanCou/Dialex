"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
  const [isDebating, setIsDebating] = useState(false)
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

  // Silently accumulates visual scores during the debate (never shown until debate ends)
  const liveVisualRef = useRef<VisualAnalysis | null>(null)

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([
    {
      id: 1,
      speaker: "ai",
      text: "Welcome to the debate. The topic is: \"Artificial Intelligence should be strictly regulated by governments.\" You are arguing FOR this motion. Please begin your opening statement.",
      timestamp: 0,
    },
  ])

  // Simulate time passing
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
          }))
        )
      }, 2000)
      return () => clearInterval(interval)
    }
  }, [isSpeaking])

  const handleVisualAnalysis = useCallback((analysis: VisualAnalysis) => {
    // Accumulate silently — never display during the debate
    liveVisualRef.current = analysis
  }, [])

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
  }, [currentTopic, userSide])

  const handleToggleSpeaking = useCallback(() => {
    if (!isSpeaking) {
      setIsSpeaking(true)
      // Simulate user speaking and getting feedback
      setTimeout(() => {
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "user",
            text: "The rapid advancement of artificial intelligence presents unprecedented challenges that require governmental oversight. Without proper regulation, we risk allowing powerful technologies to develop without safeguards for privacy, employment, and democratic processes.",
            timestamp: elapsedTime,
            feedback: {
              type: "good",
              message: "Strong opening with clear thesis statement",
            },
          },
        ])
      }, 3000)
    } else {
      setIsSpeaking(false)
      // Simulate AI response
      setTimeout(() => {
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "ai",
            text: "An interesting opening. However, I would argue that strict government regulation could stifle innovation and put us at a competitive disadvantage. The private sector has historically been better at self-regulation in emerging technologies. How do you respond to concerns about government overreach?",
            timestamp: elapsedTime + 2,
          },
        ])
      }, 1500)
    }
  }, [isSpeaking, elapsedTime])

  const router = useRouter()

  const handleReset = useCallback(() => {
    // Serialize all analytics to localStorage then navigate to results page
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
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
            {/* Topic Selection */}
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
                        : "hover:bg-secondary/50"
                    )}
                  >
                    <span className="text-sm">{topic}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Side Selection */}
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

      {/* Main Debate Interface */}

      {isDebating && (
        <div className="grid gap-6 lg:grid-cols-2 lg:h-[calc(100vh-10rem)]">
          {/* Left Column */}
          <div className="flex flex-col gap-3 overflow-hidden h-full max-h-[calc(100vh-9rem)]">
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
                        : "border-destructive text-destructive"
                    )}
                  >
                    {userSide === "for" ? "For" : "Against"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Video Feed */}
            <Card className="border-border bg-card overflow-hidden flex-1 min-h-[150px]">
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
                    onClick={handleReset}
                    title="End Debate"
                  >
                    <RotateCcw className="size-4" />
                  </Button>
                  <Button
                    size="lg"
                    className={cn(
                      "size-14 rounded-full",
                      isSpeaking && "bg-destructive hover:bg-destructive/90"
                    )}
                    onClick={handleToggleSpeaking}
                  >
                    {isSpeaking ? (
                      <MicOff className="size-5" />
                    ) : (
                      <Mic className="size-5" />
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10"
                    onClick={() => setIsPaused(!isPaused)}
                  >
                    {isPaused ? (
                      <Play className="size-4" />
                    ) : (
                      <Pause className="size-4" />
                    )}
                  </Button>
                </div>
                <Button variant="destructive" className="w-full shrink-0 h-9" onClick={handleReset}>
                  <Flag className="mr-2 size-4" />
                  End Debate
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Transcript Column */}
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
              {transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "rounded-lg p-3 sm:p-4",
                    entry.speaker === "user"
                      ? "ml-4 sm:ml-8 bg-accent/10 border-l-2 border-accent"
                      : "mr-4 sm:mr-8 bg-secondary/50 border-l-2 border-muted-foreground"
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
                    <div
                      className={cn(
                        "mt-3 flex items-start gap-2 rounded-md p-2 text-xs",
                        entry.feedback.type === "good" &&
                        "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                        entry.feedback.type === "suggestion" &&
                        "bg-accent/10 text-accent",
                        entry.feedback.type === "warning" &&
                        "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]"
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
        </div>
      )}
    </div>
  )
}
