"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AudioWaveform } from "@/components/audio-waveform"
import { EmotionIndicator, PacingIndicator } from "@/components/emotion-indicator"
import { VideoFeed, VisualAnalysis } from "@/components/video-feed"
import {
  Mic,
  MicOff,
  Play,
  Pause,
  RotateCcw,
  Settings,
  Brain,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Clock,
  Volume2,
  ChevronDown,
  Sparkles,
  Hand,
  Eye,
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
  
  const [visualAnalysis, setVisualAnalysis] = useState<VisualAnalysis>({
    gestureScore: 73,
    eyeContact: 68,
    postureScore: 72,
    expressionLabel: "Confident",
    expressionConfidence: 0.91,
  })
  const [cameraActive, setCameraActive] = useState(false)
  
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
    setVisualAnalysis(analysis)
    setCameraActive(true)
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

  const handleReset = useCallback(() => {
    setIsDebating(false)
    setIsSpeaking(false)
    setIsPaused(false)
    setElapsedTime(0)
    setTranscript([])
  }, [])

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
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Content */}
          <div className="space-y-6 lg:col-span-2">
            {/* Topic Banner */}
            <Card className="border-border bg-card">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">Current Topic</div>
                    <div className="mt-1 font-medium">{currentTopic}</div>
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

            {/* Waveform & Controls */}
            <Card className="border-border bg-card">
              <CardContent className="p-6">
                <div className="mb-6 h-24">
                  <AudioWaveform isActive={isSpeaking} />
                </div>
                <div className="flex items-center justify-center gap-4">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleReset}
                  >
                    <RotateCcw className="size-5" />
                  </Button>
                  <Button
                    size="lg"
                    className={cn(
                      "size-16 rounded-full",
                      isSpeaking && "bg-destructive hover:bg-destructive/90"
                    )}
                    onClick={handleToggleSpeaking}
                  >
                    {isSpeaking ? (
                      <MicOff className="size-6" />
                    ) : (
                      <Mic className="size-6" />
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setIsPaused(!isPaused)}
                  >
                    {isPaused ? (
                      <Play className="size-5" />
                    ) : (
                      <Pause className="size-5" />
                    )}
                  </Button>
                </div>
                <p className="mt-4 text-center text-sm text-muted-foreground">
                  {isSpeaking
                    ? "Recording... Click to stop speaking"
                    : "Click the microphone to start speaking"}
                </p>
              </CardContent>
            </Card>

            {/* Transcript */}
            <Card className="border-border bg-card">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="size-5" />
                    Live Transcript
                  </CardTitle>
                  <Badge variant="outline" className="animate-pulse-live">
                    <div className="mr-2 size-2 rounded-full bg-[oklch(0.7_0.18_160)]" />
                    Live
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="max-h-96 space-y-4 overflow-y-auto">
                  {transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        "rounded-lg p-4",
                        entry.speaker === "user"
                          ? "ml-4 bg-accent/10 border-l-2 border-accent"
                          : "mr-4 bg-secondary/50 border-l-2 border-muted-foreground"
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
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Analysis Sidebar */}
          <div className="space-y-6">
            {/* Real-time Analysis */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="size-5" />
                  Live Analysis
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="voice">
                  <TabsList className="w-full">
                    <TabsTrigger value="voice" className="flex-1">
                      <Volume2 className="mr-2 size-4" />
                      Voice
                    </TabsTrigger>
                    <TabsTrigger value="visual" className="flex-1">
                      <Eye className="mr-2 size-4" />
                      Visual
                    </TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="voice" className="mt-4 space-y-6">
                    <PacingIndicator
                      wordsPerMinute={wordsPerMinute}
                      target={{ min: 130, max: 160 }}
                    />
                    <div className="space-y-1">
                      <div className="text-sm font-medium">Emotional Analysis</div>
                      <EmotionIndicator emotions={emotions} />
                    </div>
                  </TabsContent>
                  
                  <TabsContent value="visual" className="mt-4 space-y-4">
                    {/* Live video feed with AI overlay */}
                    <VideoFeed
                      isActive={isDebating}
                      onAnalysis={handleVisualAnalysis}
                    />

                    {/* Scores driven by camera (or defaults when camera off) */}
                    {cameraActive && (
                      <>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2 text-muted-foreground">
                              <Hand className="size-4" />
                              Gesture Score
                            </span>
                            <span className="font-medium">{visualAnalysis.gestureScore}/100</span>
                          </div>
                          <Progress value={visualAnalysis.gestureScore} className="h-2" />
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2 text-muted-foreground">
                              <Eye className="size-4" />
                              Eye Contact
                            </span>
                            <span className="font-medium">{visualAnalysis.eyeContact}/100</span>
                          </div>
                          <Progress value={visualAnalysis.eyeContact} className="h-2" />
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2 text-muted-foreground">
                              <Eye className="size-4" />
                              Posture
                            </span>
                            <span className="font-medium">{visualAnalysis.postureScore}/100</span>
                          </div>
                          <Progress value={visualAnalysis.postureScore} className="h-2" />
                        </div>
                      </>
                    )}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* AI Tips */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="size-5 text-accent" />
                  AI Tips
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg bg-secondary/50 p-3">
                  <p className="text-sm">
                    <span className="font-medium text-accent">Try this:</span> Use the SEEC method (Statement, Explanation, Example, Conclusion) for stronger arguments.
                  </p>
                </div>
                <div className="rounded-lg bg-secondary/50 p-3">
                  <p className="text-sm">
                    <span className="font-medium text-[oklch(0.75_0.15_45)]">Watch out:</span> Your pace increases when making key points. Slow down for emphasis.
                  </p>
                </div>
                <div className="rounded-lg bg-secondary/50 p-3">
                  <p className="text-sm">
                    <span className="font-medium text-[oklch(0.7_0.18_160)]">Well done:</span> Great use of rhetorical questions in your opening!
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card className="border-border bg-card">
              <CardContent className="p-4">
                <Button variant="destructive" className="w-full" onClick={handleReset}>
                  End Debate
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
