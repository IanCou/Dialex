"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import { useLiveArena, type PhaseJudgesNotes } from "@/hooks/use-live-arena"
import { useTranscription } from "@/hooks/use-transcription"
import { useDebateAI } from "@/hooks/use-debate-ai"
import { useHume } from "@/hooks/use-hume"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { AudioWaveform } from "@/components/audio-waveform"
import {
  Mic,
  MicOff,
  Users,
  Trophy,
  Clock,
  Swords,
  Search,
  X,
  MessageSquare,
  TrendingUp,
  TrendingDown,
  Zap,
  Shield,
  Target,
  Flag,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Loader2,
  FastForward,
  Scale,
  SendHorizonal,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface User {
  id: string
  name: string
  email: string
  elo: number
  wins: number
  losses: number
}

interface TranscriptEntry {
  id: number
  speaker: "self" | "opponent"
  text: string
  timestamp: number
}

function getRank(elo: number): string {
  if (elo >= 2200) return "Grandmaster"
  if (elo >= 2000) return "Master"
  if (elo >= 1800) return "Expert"
  if (elo >= 1400) return "Advanced"
  if (elo >= 1000) return "Intermediate"
  return "Beginner"
}

export default function LiveDebatePage() {
  const searchParams = useSearchParams()
  const isCasual = searchParams.get("mode") === "casual"

  // ── User from localStorage ───────────────────────────────────────────
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  useEffect(() => {
    const userStr = localStorage.getItem("user")
    if (userStr) {
      try {
        setCurrentUser(JSON.parse(userStr))
      } catch {
        /* ignore */
      }
    }
  }, [])

  // ── Local state ──────────────────────────────────────────────────────
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [opponentInterimText, setOpponentInterimText] = useState("")
  const [elapsedTime, setElapsedTime] = useState(0)
  const [manualText, setManualText] = useState("")
  const micStreamRef = useRef<MediaStream | null>(null)
  const transcriptRef = useRef<TranscriptEntry[]>([])
  transcriptRef.current = transcript

  // ── Live Arena WebSocket hook ────────────────────────────────────────
  const {
    arenaState,
    opponent,
    topic,
    yourSide,
    rounds,
    currentRound,
    isYourTurn,
    roundTimeLeft,
    scores,
    judgesNotes,
    debateResult,
    searchTime,
    error: arenaError,
    joinQueue,
    leaveQueue,
    acceptMatch,
    declineMatch,
    sendTranscriptUpdate,
    yieldTurn,
    forfeit,
    reset,
  } = useLiveArena({
    userId: currentUser?.id ?? "",
    userEmail: currentUser?.email ?? "",
    userName: currentUser?.name ?? "",
    userElo: currentUser?.elo ?? 1200,
    mode: isCasual ? "casual" : "ranked",
    onOpponentTranscript: (text, isFinal, timestamp) => {
      if (isFinal) {
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "opponent" as const,
            text,
            timestamp,
          },
        ])
        setOpponentInterimText("")
      } else {
        setOpponentInterimText(text)
      }
    },
  })

  // ── Transcription hook (ElevenLabs STT) ──────────────────────────────
  const {
    isRecording,
    interimText,
    error: transcriptionError,
    startRecording,
    stopRecording,
  } = useTranscription({
    onFinalTranscript: (text) => {
      const ts = elapsedTime
      setTranscript((prev) => [
        ...prev,
        { id: prev.length + 1, speaker: "self" as const, text, timestamp: ts },
      ])
      sendTranscriptUpdate(text, true, ts)
    },
  })

  // Send interim text to opponent for live preview
  useEffect(() => {
    if (interimText && isYourTurn) {
      sendTranscriptUpdate(interimText, false, elapsedTime)
    }
  }, [interimText, isYourTurn, sendTranscriptUpdate, elapsedTime])

  // ── Gemini coaching ──────────────────────────────────────────────────
  const {
    tips: aiTips,
    lastFeedback,
    analyze,
  } = useDebateAI({
    topic: topic ?? "",
    userSide: yourSide ?? "for",
  })

  // ── Hume prosody ─────────────────────────────────────────────────────
  const userTranscriptTextRef = useRef("")
  useEffect(() => {
    userTranscriptTextRef.current = transcript
      .filter((t) => t.speaker === "self")
      .map((t) => t.text)
      .join(" ")
  }, [transcript])

  const {
    wpm: humeWpm,
    emotions: humeEmotions,
    startCapture: humeStartCapture,
    stopCapture: humeStopCapture,
  } = useHume({
    getTranscriptText: () => userTranscriptTextRef.current,
  })

  // ── Elapsed time during debate ───────────────────────────────────────
  useEffect(() => {
    if (arenaState === "debating") {
      const interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1)
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [arenaState])

  // ── Mic control ──────────────────────────────────────────────────────
  const handleStartSpeaking = useCallback(async () => {
    if (!isYourTurn || isRecording) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      micStreamRef.current = stream
      humeStartCapture(stream)
    } catch {
      /* continue without Hume */
    }
    await startRecording()
  }, [isYourTurn, isRecording, startRecording, humeStartCapture])

  const handleStopSpeaking = useCallback(() => {
    if (!isRecording) return
    stopRecording()
    humeStopCapture()
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop())
      micStreamRef.current = null
    }
    // Trigger coaching analysis after speaking
    const transcriptForAnalysis = transcriptRef.current.map((t) => ({
      speaker: t.speaker === "self" ? "user" : "opponent",
      text: t.text,
      timestamp: t.timestamp,
    }))
    if (transcriptForAnalysis.length >= 2) {
      analyze(transcriptForAnalysis)
    }
  }, [isRecording, stopRecording, humeStopCapture, analyze])

  const handleManualSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      const text = manualText.trim()
      if (!text || !isYourTurn) return
      const ts = elapsedTime
      setTranscript((prev) => [
        ...prev,
        { id: prev.length + 1, speaker: "self" as const, text, timestamp: ts },
      ])
      sendTranscriptUpdate(text, true, ts)
      setManualText("")
    },
    [manualText, isYourTurn, elapsedTime, sendTranscriptUpdate],
  )

  const handleYieldTurn = useCallback(() => {
    if (isRecording) {
      handleStopSpeaking()
    }
    yieldTurn()
  }, [isRecording, handleStopSpeaking, yieldTurn])

  // Auto-stop recording when turn ends
  useEffect(() => {
    if (!isYourTurn && isRecording) {
      handleStopSpeaking()
    }
  }, [isYourTurn, isRecording, handleStopSpeaking])

  // ── Update localStorage on debate end ────────────────────────────────
  useEffect(() => {
    if (debateResult && currentUser) {
      const updatedUser = {
        ...currentUser,
        elo: debateResult.eloAfter,
        wins:
          debateResult.result === "win"
            ? currentUser.wins + 1
            : currentUser.wins,
        losses:
          debateResult.result === "loss"
            ? currentUser.losses + 1
            : currentUser.losses,
      }
      localStorage.setItem("user", JSON.stringify(updatedUser))
      setCurrentUser(updatedUser)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debateResult])

  // ── Helpers ──────────────────────────────────────────────────────────
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const handlePlayAgain = () => {
    reset()
    setTranscript([])
    setOpponentInterimText("")
    setElapsedTime(0)
  }

  const userElo = currentUser?.elo ?? 1200
  const userName = currentUser?.name ?? "Guest"
  const userRank = getRank(userElo)
  const userInitials = userName
    .split(" ")
    .map((n) => n[0])
    .join("")

  // ── IDLE STATE ───────────────────────────────────────────────────────
  if (arenaState === "idle") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold">
            {isCasual ? "Casual Arena" : "Ranked Arena"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {isCasual
              ? "Practice against real opponents without ELO stakes"
              : "Compete in ranked matches and climb the leaderboard"}
          </p>
        </div>

        <Card className="mx-auto max-w-md border-border bg-card">
          <CardContent className="p-8 text-center">
            <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-accent/10">
              {isCasual ? (
                <Users className="size-10 text-accent" />
              ) : (
                <Trophy className="size-10 text-[oklch(0.8_0.15_85)]" />
              )}
            </div>

            <h2 className="mb-2 text-xl font-semibold">Ready to Debate?</h2>
            <p className="mb-6 text-sm text-muted-foreground">
              {isCasual
                ? "Find an opponent and practice your skills"
                : "Find a ranked opponent near your skill level"}
            </p>

            {/* User Card */}
            <div className="mb-6 rounded-lg border border-border bg-secondary/30 p-4">
              <div className="flex items-center gap-4">
                <Avatar className="size-12">
                  <AvatarFallback className="bg-accent text-accent-foreground">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 text-left">
                  <div className="font-medium">{userName}</div>
                  <div className="text-sm text-muted-foreground">
                    {userRank} - {userElo} ELO
                  </div>
                </div>
                {currentUser && (
                  <Badge variant="outline">
                    {currentUser.wins + currentUser.losses > 0
                      ? `${Math.round((currentUser.wins / (currentUser.wins + currentUser.losses)) * 100)}% WR`
                      : "No games"}
                  </Badge>
                )}
              </div>
            </div>

            {!currentUser && (
              <p className="mb-4 text-sm text-destructive">
                Please log in to use the Live Arena.
              </p>
            )}

            {arenaError && (
              <p className="mb-4 text-sm text-destructive">{arenaError}</p>
            )}

            <Button
              size="lg"
              className="w-full"
              onClick={joinQueue}
              disabled={!currentUser}
            >
              <Search className="mr-2 size-5" />
              Find Opponent
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ── SEARCHING STATE ──────────────────────────────────────────────────
  if (arenaState === "queued") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-md border-border bg-card">
          <CardContent className="p-8 text-center">
            <div className="mb-6">
              <div className="relative mx-auto size-24">
                <div className="absolute inset-0 animate-ping rounded-full bg-accent/20" />
                <div className="absolute inset-2 animate-pulse rounded-full bg-accent/30" />
                <div className="absolute inset-4 flex items-center justify-center rounded-full bg-accent/40">
                  <Search className="size-8 text-accent" />
                </div>
              </div>
            </div>

            <h2 className="mb-2 text-xl font-semibold">
              Searching for Opponent
            </h2>
            <p className="mb-4 text-muted-foreground">
              Finding a player near your skill level...
            </p>

            <div className="mb-6 flex items-center justify-center gap-2 font-mono text-2xl font-bold">
              <Clock className="size-6 text-muted-foreground" />
              {formatTime(searchTime)}
            </div>

            <div className="mb-6 text-sm text-muted-foreground">
              ELO Range: {userElo - 200} - {userElo + 200}
            </div>

            <Button variant="outline" className="w-full" onClick={leaveQueue}>
              <X className="mr-2 size-4" />
              Cancel Search
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ── MATCH FOUND STATE ────────────────────────────────────────────────
  if (arenaState === "match_found" && opponent) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-2xl border-border bg-card">
          <CardContent className="p-8">
            <div className="mb-8 text-center">
              <Badge className="mb-4 bg-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]-foreground">
                Match Found!
              </Badge>
              <h2 className="text-2xl font-bold">Opponent Found</h2>
              {topic && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Topic: {topic}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-8">
              {/* You */}
              <div className="flex-1 text-center">
                <Avatar className="mx-auto size-20 ring-2 ring-accent ring-offset-2 ring-offset-background">
                  <AvatarFallback className="bg-accent text-lg text-accent-foreground">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-3 font-semibold">{userName}</div>
                <div className="text-sm text-muted-foreground">{userRank}</div>
                <div className="mt-1 text-lg font-bold">{userElo}</div>
                {yourSide && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-2",
                      yourSide === "for"
                        ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                        : "border-destructive text-destructive",
                    )}
                  >
                    {yourSide === "for" ? "FOR" : "AGAINST"}
                  </Badge>
                )}
              </div>

              {/* VS */}
              <div className="flex flex-col items-center">
                <div className="flex size-14 items-center justify-center rounded-full bg-secondary">
                  <Swords className="size-7 text-muted-foreground" />
                </div>
                <span className="mt-2 text-sm font-bold text-muted-foreground">
                  VS
                </span>
              </div>

              {/* Opponent */}
              <div className="flex-1 text-center">
                <Avatar className="mx-auto size-20 ring-2 ring-destructive ring-offset-2 ring-offset-background">
                  <AvatarFallback className="bg-destructive text-lg text-destructive-foreground">
                    {opponent.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-3 font-semibold">{opponent.name}</div>
                <div className="text-sm text-muted-foreground">
                  {getRank(opponent.elo)}
                </div>
                <div className="mt-1 text-lg font-bold">{opponent.elo}</div>
                {yourSide && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-2",
                      yourSide === "for"
                        ? "border-destructive text-destructive"
                        : "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]",
                    )}
                  >
                    {yourSide === "for" ? "AGAINST" : "FOR"}
                  </Badge>
                )}
              </div>
            </div>

            {!isCasual && (
              <div className="mt-6 rounded-lg bg-secondary/50 p-4 text-center">
                <div className="text-sm text-muted-foreground">
                  Potential ELO Change
                </div>
                <div className="mt-2 flex items-center justify-center gap-6">
                  <div className="flex items-center gap-2 text-[oklch(0.7_0.18_160)]">
                    <TrendingUp className="size-4" />
                    <span className="font-semibold">
                      Win: +
                      {Math.floor(
                        15 + (opponent.elo - userElo) * 0.04,
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-destructive">
                    <TrendingDown className="size-4" />
                    <span className="font-semibold">
                      Loss: -
                      {Math.floor(
                        12 + (userElo - opponent.elo) * 0.04,
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-8 flex gap-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={declineMatch}
              >
                Decline
              </Button>
              <Button className="flex-1" onClick={acceptMatch}>
                <Zap className="mr-2 size-4" />
                Accept Match
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ── DEBATING STATE ───────────────────────────────────────────────────
  if (arenaState === "debating" && opponent && topic && yourSide) {
    const totalRounds = rounds.length || 6
    const roundProgress = currentRound
      ? ((currentRound.round_index + 1) / totalRounds) * 100
      : 0

    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Match Header */}
        <div className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Avatar className="size-10 ring-2 ring-accent">
                <AvatarFallback className="bg-accent text-accent-foreground">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <div>
                <div className="font-medium">{userName}</div>
                <div className="text-xs text-muted-foreground">
                  {scores.yourScore} pts
                </div>
              </div>
            </div>

            <div className="text-center">
              <div className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1">
                <Clock className="size-4" />
                <span className="font-mono font-bold">
                  {formatTime(elapsedTime)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="text-right">
                <div className="font-medium">{opponent.name}</div>
                <div className="text-xs text-muted-foreground">
                  {scores.opponentScore} pts
                </div>
              </div>
              <Avatar className="size-10 ring-2 ring-destructive">
                <AvatarFallback className="bg-destructive text-destructive-foreground">
                  {opponent.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>

          <Button variant="destructive" size="sm" onClick={forfeit}>
            <Flag className="mr-2 size-4" />
            Forfeit
          </Button>
        </div>

        {/* Round Progress */}
        <div className="mb-6 flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">
              {currentRound
                ? `Round ${currentRound.round_index + 1}/${totalRounds}: ${currentRound.round_name}`
                : "Preparing..."}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Clock className="size-4 text-muted-foreground" />
              <span
                className={cn(
                  "font-mono font-bold",
                  roundTimeLeft <= 10 && roundTimeLeft > 0 && "text-destructive",
                )}
              >
                {formatTime(roundTimeLeft)}
              </span>
            </div>
          </div>
          <Progress value={roundProgress} className="h-2" />
          <div className="flex gap-1">
            {(rounds.length > 0 ? rounds : ROUND_STRUCTURE_CLIENT).map(
              (r, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex-1 rounded-sm py-1 text-center text-[10px]",
                    currentRound && i === currentRound.round_index
                      ? "bg-accent text-accent-foreground"
                      : currentRound && i < currentRound.round_index
                        ? "bg-accent/30 text-accent-foreground/70"
                        : "bg-secondary text-muted-foreground",
                  )}
                >
                  {r.round_name}
                </div>
              ),
            )}
          </div>
        </div>

        {/* Topic */}
        <Card className="mb-6 border-border bg-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">
                  Debate Topic
                </div>
                <div className="mt-1 font-medium">{topic}</div>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  yourSide === "for"
                    ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                    : "border-destructive text-destructive",
                )}
              >
                You: {yourSide === "for" ? "For" : "Against"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Debate Area */}
          <div className="space-y-6 lg:col-span-2">
            {/* Speaking Status */}
            <Card className="border-border bg-card">
              <CardContent className="p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "size-3 rounded-full",
                        isYourTurn && isRecording && "animate-pulse bg-accent",
                        !isYourTurn &&
                          currentRound &&
                          "animate-pulse bg-destructive",
                        !currentRound && "bg-muted",
                      )}
                    />
                    <span className="text-sm font-medium">
                      {isYourTurn
                        ? isRecording
                          ? "You are speaking"
                          : "Your turn - click mic to speak"
                        : currentRound
                          ? `${opponent.name} is speaking`
                          : "Waiting for round..."}
                    </span>
                  </div>
                  {isYourTurn && humeWpm > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {humeWpm} WPM
                    </Badge>
                  )}
                </div>

                <div className="mb-6 h-24">
                  <AudioWaveform isActive={isRecording || !isYourTurn} />
                </div>

                <div className="flex items-center justify-center gap-4">
                  <Button
                    size="lg"
                    className={cn(
                      "size-16 rounded-full",
                      isRecording && "bg-destructive hover:bg-destructive/90",
                    )}
                    onClick={
                      isRecording ? handleStopSpeaking : handleStartSpeaking
                    }
                    disabled={!isYourTurn}
                  >
                    {isRecording ? (
                      <MicOff className="size-6" />
                    ) : (
                      <Mic className="size-6" />
                    )}
                  </Button>
                  {isYourTurn && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleYieldTurn}
                    >
                      <FastForward className="mr-2 size-4" />
                      Yield My Time
                    </Button>
                  )}
                </div>

                {/* Interim text preview */}
                {isRecording && interimText && (
                  <div className="mt-4 rounded-lg bg-accent/10 p-3 text-sm italic text-muted-foreground">
                    {interimText}
                  </div>
                )}

                {transcriptionError && (
                  <div className="mt-4 flex items-center gap-2 text-sm text-destructive">
                    <AlertCircle className="size-4" />
                    {transcriptionError}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Transcript */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="size-5" />
                  Transcript
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="max-h-80 space-y-4 overflow-y-auto">
                  {transcript.length === 0 && !opponentInterimText ? (
                    <p className="text-center text-sm text-muted-foreground">
                      {isYourTurn
                        ? "Click the microphone to begin speaking..."
                        : "Waiting for opponent to speak..."}
                    </p>
                  ) : (
                    <>
                      {transcript.map((entry) => (
                        <div
                          key={entry.id}
                          className={cn(
                            "rounded-lg p-4",
                            entry.speaker === "self"
                              ? "ml-4 border-l-2 border-accent bg-accent/10"
                              : "mr-4 border-l-2 border-destructive bg-destructive/10",
                          )}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-medium">
                              {entry.speaker === "self"
                                ? "You"
                                : opponent.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatTime(entry.timestamp)}
                            </span>
                          </div>
                          <p className="text-sm leading-relaxed">
                            {entry.text}
                          </p>
                        </div>
                      ))}
                      {/* Opponent interim text */}
                      {opponentInterimText && !isYourTurn && (
                        <div className="mr-4 rounded-lg border-l-2 border-destructive/50 bg-destructive/5 p-4">
                          <div className="mb-2 text-xs font-medium text-muted-foreground">
                            {opponent.name} (speaking...)
                          </div>
                          <p className="text-sm italic leading-relaxed text-muted-foreground">
                            {opponentInterimText}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Score Board */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle>Live Scores</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>{userName}</span>
                    <span className="font-bold">{scores.yourScore}</span>
                  </div>
                  <Progress
                    value={
                      (scores.yourScore /
                        (scores.yourScore + scores.opponentScore || 1)) *
                      100
                    }
                    className="h-2"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>{opponent.name}</span>
                    <span className="font-bold">{scores.opponentScore}</span>
                  </div>
                  <Progress
                    value={
                      (scores.opponentScore /
                        (scores.yourScore + scores.opponentScore || 1)) *
                      100
                    }
                    className="h-2 [&>div]:bg-destructive"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Judges' Notes */}
            {judgesNotes.length > 0 && (
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Scale className="size-5" />
                    Judges&apos; Notes
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {judgesNotes.map((phase) => (
                    <div key={phase.phase}>
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {phase.phase}
                      </div>
                      {/* Per-criterion bars */}
                      <div className="space-y-1.5">
                        {(
                          Object.entries(phase.yourScorecard.criteria) as [
                            string,
                            { score: number; note: string },
                          ][]
                        ).map(([criterion, yours]) => {
                          const theirs = (
                            phase.opponentScorecard.criteria as Record<
                              string,
                              { score: number; note: string }
                            >
                          )[criterion]
                          return (
                            <div key={criterion} className="group">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="capitalize text-muted-foreground">
                                  {criterion}
                                </span>
                                <span className="font-medium tabular-nums">
                                  <span className="text-accent-foreground">
                                    {yours.score}
                                  </span>
                                  <span className="text-muted-foreground">
                                    {" "}
                                    / {theirs?.score ?? 0}
                                  </span>
                                </span>
                              </div>
                              <div className="flex h-1.5 gap-0.5">
                                <div
                                  className="rounded-l-full bg-accent"
                                  style={{
                                    width: `${(yours.score / 20) * 100}%`,
                                  }}
                                />
                                <div
                                  className="rounded-r-full bg-destructive/60"
                                  style={{
                                    width: `${((theirs?.score ?? 0) / 20) * 100}%`,
                                  }}
                                />
                              </div>
                              {yours.note && (
                                <p className="mt-0.5 hidden text-[10px] leading-tight text-muted-foreground group-hover:block">
                                  {yours.note}
                                </p>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      {/* Summary */}
                      {phase.yourScorecard.summary && (
                        <p className="mt-2 text-[11px] italic leading-snug text-muted-foreground">
                          {phase.yourScorecard.summary}
                        </p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Match Stats */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle>Match Stats</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Zap className="size-4" />
                    Your Arguments
                  </span>
                  <span className="font-medium">
                    {transcript.filter((t) => t.speaker === "self").length}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Shield className="size-4" />
                    Opponent Arguments
                  </span>
                  <span className="font-medium">
                    {transcript.filter((t) => t.speaker === "opponent").length}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Target className="size-4" />
                    Your Score
                  </span>
                  <span className="font-medium">{scores.yourScore}</span>
                </div>
              </CardContent>
            </Card>

            {/* Hume Emotions */}
            {humeEmotions.length > 0 && isYourTurn && (
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="size-5" />
                    Prosody
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {humeEmotions.map((emotion) => (
                    <div key={emotion.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span>{emotion.name}</span>
                        <span>{Math.round(emotion.value * 100)}%</span>
                      </div>
                      <Progress
                        value={emotion.value * 100}
                        className="h-1.5"
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* AI Coaching Tips */}
            {aiTips.length > 0 && (
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="size-5" />
                    AI Coach
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {aiTips.map((tip, i) => (
                    <div
                      key={i}
                      className={cn(
                        "rounded-lg p-3 text-xs",
                        tip.type === "good" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                        tip.type === "suggestion" && "bg-accent/10 text-accent-foreground",
                        tip.type === "warning" && "bg-destructive/10 text-destructive",
                      )}
                    >
                      <div className="mb-1 flex items-center gap-1">
                        {tip.type === "good" && (
                          <CheckCircle2 className="size-3" />
                        )}
                        {tip.type === "suggestion" && (
                          <Sparkles className="size-3" />
                        )}
                        {tip.type === "warning" && (
                          <AlertCircle className="size-3" />
                        )}
                        <span className="font-medium capitalize">
                          {tip.type}
                        </span>
                      </div>
                      {tip.message}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Manual text input for testing */}
        <form
          onSubmit={handleManualSubmit}
          className="mt-6 flex gap-2 rounded-lg border border-dashed border-border bg-card p-3"
        >
          <Input
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder={
              isYourTurn
                ? "Type your argument and press Enter..."
                : "Waiting for your turn..."
            }
            disabled={!isYourTurn}
            className="flex-1"
          />
          <Button type="submit" size="sm" disabled={!isYourTurn || !manualText.trim()}>
            <SendHorizonal className="mr-2 size-4" />
            Send
          </Button>
        </form>
      </div>
    )
  }

  // ── FINISHED STATE ───────────────────────────────────────────────────
  if (arenaState === "finished" && debateResult) {
    const result = debateResult.result
    const eloChange = debateResult.eloChange

    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-2xl border-border bg-card">
          <CardContent className="p-8 text-center">
            <div
              className={cn(
                "mx-auto mb-6 flex size-24 items-center justify-center rounded-full",
                result === "win" && "bg-[oklch(0.7_0.18_160/0.1)]",
                result === "loss" && "bg-destructive/10",
                result === "draw" && "bg-secondary",
              )}
            >
              {result === "win" && (
                <Trophy className="size-12 text-[oklch(0.7_0.18_160)]" />
              )}
              {result === "loss" && (
                <TrendingDown className="size-12 text-destructive" />
              )}
              {result === "draw" && (
                <Swords className="size-12 text-muted-foreground" />
              )}
            </div>

            <h2
              className={cn(
                "mb-2 text-3xl font-bold",
                result === "win" && "text-[oklch(0.7_0.18_160)]",
                result === "loss" && "text-destructive",
              )}
            >
              {result === "win" && "Victory!"}
              {result === "loss" && "Defeat"}
              {result === "draw" && "Draw"}
            </h2>

            <p className="mb-8 text-muted-foreground">
              {result === "win" &&
                "Congratulations! You outperformed your opponent."}
              {result === "loss" &&
                "Good effort! Learn from this match and come back stronger."}
              {result === "draw" && "A closely matched debate. Well fought!"}
            </p>

            {/* Final Scores */}
            <div className="mb-8 flex items-center justify-center gap-8">
              <div className="text-center">
                <Avatar className="mx-auto size-16 ring-2 ring-accent">
                  <AvatarFallback className="bg-accent text-accent-foreground">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-2 font-medium">{userName}</div>
                <div className="text-2xl font-bold">
                  {debateResult.yourScore}
                </div>
              </div>

              <div className="text-2xl font-bold text-muted-foreground">-</div>

              <div className="text-center">
                <Avatar className="mx-auto size-16 ring-2 ring-destructive">
                  <AvatarFallback className="bg-destructive text-destructive-foreground">
                    {opponent
                      ? opponent.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                      : "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-2 font-medium">
                  {opponent?.name ?? "Opponent"}
                </div>
                <div className="text-2xl font-bold">
                  {debateResult.opponentScore}
                </div>
              </div>
            </div>

            {/* ELO Change */}
            {!isCasual && eloChange !== 0 && (
              <div className="mb-8 rounded-lg bg-secondary p-4">
                <div className="text-sm text-muted-foreground">ELO Change</div>
                <div
                  className={cn(
                    "text-3xl font-bold",
                    eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                    eloChange < 0 && "text-destructive",
                  )}
                >
                  {eloChange > 0 ? "+" : ""}
                  {eloChange}
                </div>
                <div className="text-sm text-muted-foreground">
                  New Rating: {debateResult.eloAfter}
                </div>
              </div>
            )}

            {/* Judge Decision Breakdown */}
            {judgesNotes.length > 0 && (
              <div className="mb-8 space-y-4 text-left">
                <h3 className="flex items-center justify-center gap-2 text-lg font-semibold">
                  <Scale className="size-5" />
                  Judge&apos;s Decision
                </h3>
                {judgesNotes.map((phase) => (
                  <div
                    key={phase.phase}
                    className="rounded-lg border border-border bg-secondary/50 p-4"
                  >
                    <div className="mb-3 text-sm font-semibold uppercase tracking-wide text-accent-foreground">
                      {phase.phase}
                    </div>
                    <div className="space-y-2">
                      {(
                        Object.entries(phase.yourScorecard.criteria) as [
                          string,
                          { score: number; note: string },
                        ][]
                      ).map(([criterion, yours]) => {
                        const theirs = (
                          phase.opponentScorecard.criteria as Record<
                            string,
                            { score: number; note: string }
                          >
                        )[criterion]
                        return (
                          <div key={criterion}>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium capitalize">
                                {criterion}
                              </span>
                              <span className="tabular-nums">
                                <span
                                  className={cn(
                                    "font-semibold",
                                    yours.score > (theirs?.score ?? 0)
                                      ? "text-[oklch(0.7_0.18_160)]"
                                      : yours.score < (theirs?.score ?? 0)
                                        ? "text-destructive"
                                        : "text-muted-foreground",
                                  )}
                                >
                                  {yours.score}
                                </span>
                                <span className="text-muted-foreground">
                                  {" "}
                                  vs {theirs?.score ?? 0}
                                </span>
                              </span>
                            </div>
                            <div className="mt-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                              <div
                                className="rounded-l-full bg-accent"
                                style={{
                                  width: `${(yours.score / 20) * 100}%`,
                                }}
                              />
                              <div
                                className="rounded-r-full bg-destructive/60"
                                style={{
                                  width: `${((theirs?.score ?? 0) / 20) * 100}%`,
                                }}
                              />
                            </div>
                            {yours.note && (
                              <p className="mt-1 text-xs leading-snug text-muted-foreground">
                                {yours.note}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    {phase.yourScorecard.summary && (
                      <p className="mt-3 border-t border-border pt-2 text-xs italic leading-snug text-muted-foreground">
                        {phase.yourScorecard.summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-4">
              <Button variant="outline" className="flex-1" asChild>
                <a href="/dashboard">Back to Dashboard</a>
              </Button>
              <Button className="flex-1" onClick={handlePlayAgain}>
                <Swords className="mr-2 size-4" />
                Play Again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ── Loading/fallback ─────────────────────────────────────────────────
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="text-center">
        <Loader2 className="mx-auto size-8 animate-spin text-muted-foreground" />
        <p className="mt-4 text-sm text-muted-foreground">
          Connecting to arena...
        </p>
      </div>
    </div>
  )
}

// Fallback round structure for UI display when server rounds haven't arrived yet
const ROUND_STRUCTURE_CLIENT = [
  { round_index: 0, round_name: "Opening", round_key: "opening", speaker_role: "player1", duration_seconds: 180 },
  { round_index: 1, round_name: "Opening", round_key: "opening", speaker_role: "player2", duration_seconds: 180 },
  { round_index: 2, round_name: "Rebuttal", round_key: "rebuttal", speaker_role: "player1", duration_seconds: 120 },
  { round_index: 3, round_name: "Rebuttal", round_key: "rebuttal", speaker_role: "player2", duration_seconds: 120 },
  { round_index: 4, round_name: "Closing", round_key: "closing", speaker_role: "player1", duration_seconds: 60 },
  { round_index: 5, round_name: "Closing", round_key: "closing", speaker_role: "player2", duration_seconds: 60 },
]
