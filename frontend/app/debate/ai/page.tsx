"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { useTranscription } from "@/hooks/use-transcription"
import { useDebateAI } from "@/hooks/use-debate-ai"
import { useRAG } from "@/hooks/use-rag"
import { useHume } from "@/hooks/use-hume"
import { useNotes } from "@/hooks/use-notes"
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
  Loader2,
  Volume2,
  Timer,
  SkipForward,
  FileText,
  Upload,
  Trash2,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import { getBackendUrl } from "@/lib/config"

const BACKEND_URL = getBackendUrl()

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

// Debate round structure with durations in seconds
interface DebateRound {
  name: string
  type: "user" | "ai"
  roundKey: "opening" | "rebuttal" | "closing"
  duration: number // seconds
  label: string
}

const DEBATE_ROUNDS: DebateRound[] = [
  { name: "Your Opening", type: "user", roundKey: "opening", duration: 180, label: "Opening Statement" },
  { name: "AI Opening", type: "ai", roundKey: "opening", duration: 0, label: "AI Opening Statement" },
  { name: "Your Rebuttal", type: "user", roundKey: "rebuttal", duration: 120, label: "Rebuttal" },
  { name: "AI Rebuttal", type: "ai", roundKey: "rebuttal", duration: 0, label: "AI Rebuttal" },
  { name: "Your Closing", type: "user", roundKey: "closing", duration: 60, label: "Closing Statement" },
  { name: "AI Closing", type: "ai", roundKey: "closing", duration: 0, label: "AI Closing Statement" },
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
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [difficulty, setDifficulty] = useState("medium")
  const [currentTopic, setCurrentTopic] = useState(topics[0])
  const [userSide, setUserSide] = useState<"for" | "against">("for")

  // Round management
  const [currentRoundIndex, setCurrentRoundIndex] = useState(0)
  const [roundTimeLeft, setRoundTimeLeft] = useState(0)
  const [isAISpeaking, setIsAISpeaking] = useState(false)
  const [isGeneratingAI, setIsGeneratingAI] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)

  // Audio playback for AI TTS
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioResolveRef = useRef<(() => void) | null>(null)

  // Video / visual analysis
  const liveVisualRef = useRef<VisualAnalysis | null>(null)

  // Video recording for analytics
  const [debateId] = useState(() => crypto.randomUUID())
  const videoRecorderRef = useRef<MediaRecorder | null>(null)
  const videoChunksRef = useRef<Blob[]>([])
  const recordingStartTimeRef = useRef<number>(0) // Date.now() when recorder starts
  const debateStartTimeRef = useRef<number>(0)     // Date.now() when debate starts

  // Ref for interim text so Hume callback can read it asynchronously
  const interimTextRef = useRef("")

  // Hume prosody — pass transcript text getter for WPM calculation
  const {
    wpm: humeWpm,
    emotions: humeEmotions,
    startCapture: humeStartCapture,
    stopCapture: humeStopCapture,
  } = useHume({
    getTranscriptText: () => {
      // Include both finalized transcript entries AND live interim text
      // so WPM reflects real-time speaking pace, not just completed chunks
      const finalized = transcriptRef.current
        .filter((e) => e.speaker === "user")
        .map((e) => e.text)
        .join(" ")
      const interim = interimTextRef.current
      return interim ? `${finalized} ${interim}` : finalized
    },
  })

  // Keep a ref for the mic stream so Hume can tap into it
  const micStreamRef = useRef<MediaStream | null>(null)
  // Also keep as state so AudioWaveform re-renders when stream changes
  const [micStream, setMicStream] = useState<MediaStream | null>(null)

  // RAG search
  const [ragQuery, setRagQuery] = useState("")
  const {
    results: ragResults,
    isSearching: ragSearching,
    search: ragSearch,
  } = useRAG()

  // Note parser
  const {
    analysis: noteAnalysis,
    isAnalyzing: notesAnalyzing,
    error: notesError,
    uploadedFile: notesFile,
    previewUrl: notesPreviewUrl,
    analyzeNotes,
    clearNotes,
  } = useNotes()

  const handleNoteUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      if (!file.type.startsWith("image/")) return
      if (file.size > 10 * 1024 * 1024) return
      analyzeNotes(file, currentTopic, userSide)
      e.target.value = ""
    },
    [analyzeNotes, currentTopic, userSide],
  )

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const transcriptRef = useRef<TranscriptEntry[]>([])
  useEffect(() => {
    transcriptRef.current = transcript
  }, [transcript])

  const elapsedTimeRef = useRef(elapsedTime)
  useEffect(() => {
    elapsedTimeRef.current = elapsedTime
  }, [elapsedTime])

  const currentRound = DEBATE_ROUNDS[currentRoundIndex] ?? null

  // Debate AI integration
  const {
    tips: aiTips,
    lastFeedback,
    isAnalyzing,
    intervention,
    researchNotes,
    analyze,
    updateTranscript,
    startMonitoring,
    stopMonitoring,
    dismissIntervention,
    research,
  } = useDebateAI({
    topic: currentTopic,
    userSide,
  })

  // Transcription (ElevenLabs via backend)
  const {
    interimText,
    error: transcriptionError,
    startRecording,
    stopRecording,
    waitForComplete,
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

  // Keep interimTextRef in sync for Hume WPM calculation
  useEffect(() => {
    interimTextRef.current = interimText
  }, [interimText])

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

  // Total elapsed time counter
  useEffect(() => {
    if (isDebating) {
      const interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1)
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [isDebating])

  // Round countdown timer
  useEffect(() => {
    if (!isDebating || !currentRound || currentRound.type !== "user" || roundTimeLeft <= 0) return

    const interval = setInterval(() => {
      setRoundTimeLeft((prev) => {
        if (prev <= 1) {
          // Time's up — auto-end user turn
          clearInterval(interval)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isDebating, currentRound, roundTimeLeft])

  // When user round timer hits 0, auto-stop speaking and advance
  useEffect(() => {
    if (
      isDebating &&
      currentRound &&
      currentRound.type === "user" &&
      roundTimeLeft === 0 &&
      isSpeaking
    ) {
      handleStopSpeaking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundTimeLeft])

  const handleVisualAnalysis = useCallback((analysis: VisualAnalysis) => {
    liveVisualRef.current = analysis
  }, [])

  // Handle webcam stream ready — start recording for video analytics
  const handleStreamReady = useCallback((stream: MediaStream) => {
    try {
      // Combine video stream with audio so playback has sound
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then((audioStream) => {
          const combinedStream = new MediaStream([
            ...stream.getVideoTracks(),
            ...audioStream.getAudioTracks(),
          ])
          const recorder = new MediaRecorder(combinedStream, {
            mimeType: "video/webm; codecs=vp8,opus",
          })
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
              videoChunksRef.current.push(e.data)
            }
          }
          recorder.start(1000)
          videoRecorderRef.current = recorder
          recordingStartTimeRef.current = Date.now()
        })
        .catch(() => {
          // Fallback to video-only if audio permission denied
          const recorder = new MediaRecorder(stream, {
            mimeType: "video/webm; codecs=vp8",
          })
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
              videoChunksRef.current.push(e.data)
            }
          }
          recorder.start(1000)
          videoRecorderRef.current = recorder
          recordingStartTimeRef.current = Date.now()
        })
    } catch (err) {
      console.error("Failed to start video recorder:", err)
    }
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

  // ── Generate AI speech, add to transcript, play via TTS ──

  const generateAndPlayAISpeech = useCallback(
    async (roundKey: "opening" | "rebuttal" | "closing") => {
      setIsGeneratingAI(true)
      setIsAISpeaking(true)

      try {
        // Step 1: Generate speech text via Gemini
        const genResp = await fetch(`${BACKEND_URL}/api/debate/generate-speech`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: transcript.map((e) => ({
              speaker: e.speaker,
              text: e.text,
              timestamp: e.timestamp,
            })),
            topic: currentTopic,
            user_side: userSide,
            round_name: roundKey,
            difficulty,
            research_context: researchNotes,
          }),
        })

        if (!genResp.ok) throw new Error("Failed to generate AI speech")
        const { text: aiText } = await genResp.json()

        // Step 2: Add AI text to transcript
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "ai" as const,
            text: aiText,
            timestamp: elapsedTimeRef.current,
          },
        ])

        setIsGeneratingAI(false)

        // Step 3: Play via TTS
        const ttsResp = await fetch(`${BACKEND_URL}/api/tts/speak`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: aiText }),
        })

        if (!ttsResp.ok) throw new Error("TTS failed")
        const audioBlob = await ttsResp.blob()
        const audioUrl = URL.createObjectURL(audioBlob)

        const audio = new Audio(audioUrl)
        audioRef.current = audio

        await new Promise<void>((resolve) => {
          audioResolveRef.current = resolve
          audio.onended = () => {
            URL.revokeObjectURL(audioUrl)
            audioResolveRef.current = null
            resolve()
          }
          audio.onerror = () => {
            URL.revokeObjectURL(audioUrl)
            audioResolveRef.current = null
            resolve()
          }
          audio.play()
        })
      } catch (err) {
        console.error("AI speech error:", err)
        // If generation failed, add a fallback message
        if (isGeneratingAI) {
          setTranscript((prev) => [
            ...prev,
            {
              id: prev.length + 1,
              speaker: "ai" as const,
              text: "[AI speech generation failed — please check backend connection]",
              timestamp: elapsedTimeRef.current,
            },
          ])
        }
      } finally {
        setIsGeneratingAI(false)
        setIsAISpeaking(false)
        audioRef.current = null
      }
    },
    [transcript, currentTopic, userSide, difficulty, isGeneratingAI, researchNotes],
  )

  // ── Advance to next round ──

  const advanceRound = useCallback(async () => {
    const nextIndex = currentRoundIndex + 1
    if (nextIndex >= DEBATE_ROUNDS.length) {
      // Debate is over
      handleEndDebate()
      return
    }

    setCurrentRoundIndex(nextIndex)
    const nextRound = DEBATE_ROUNDS[nextIndex]

    if (nextRound.type === "ai") {
      // AI turn: generate speech, then auto-advance to next round
      await generateAndPlayAISpeech(nextRound.roundKey)

      // After AI finishes, advance again
      const afterAIIndex = nextIndex + 1
      if (afterAIIndex >= DEBATE_ROUNDS.length) {
        handleEndDebate()
        return
      }
      setCurrentRoundIndex(afterAIIndex)
      const afterAIRound = DEBATE_ROUNDS[afterAIIndex]
      setRoundTimeLeft(afterAIRound.duration)
    } else {
      // User turn: set timer
      setRoundTimeLeft(nextRound.duration)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRoundIndex, generateAndPlayAISpeech])

  // ── Start / Stop speaking ──

  const handleStartSpeaking = useCallback(async () => {
    if (isSpeaking || !currentRound || currentRound.type !== "user") return
    setIsSpeaking(true)

    // Get a single mic stream shared between Hume and transcription
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      micStreamRef.current = stream
      setMicStream(stream)
      humeStartCapture(stream)
    } catch {
      // Mic access failed entirely
      setIsSpeaking(false)
      return
    }

    // Pass the existing stream so transcription doesn't open a second mic
    await startRecording(stream)
  }, [isSpeaking, currentRound, startRecording, humeStartCapture])

  const handleStopSpeaking = useCallback(() => {
    if (!isSpeaking) return
    setIsSpeaking(false)
    stopRecording()
    humeStopCapture()

    // Delay stopping mic tracks so the MediaRecorder can flush its final
    // audio chunk (ondataavailable + onstop fire asynchronously after
    // recorder.stop()).  Without this the stream is torn down before the
    // last data event is emitted.
    const stream = micStreamRef.current
    micStreamRef.current = null
    setMicStream(null)
    if (stream) {
      setTimeout(() => {
        stream.getTracks().forEach((t) => t.stop())
      }, 500)
    }
  }, [isSpeaking, stopRecording, humeStopCapture])

  // ── End user turn (stop mic, wait for transcript, then advance to AI) ──

  const handleEndTurn = useCallback(async () => {
    handleStopSpeaking()
    // Wait for the final transcript to actually arrive before advancing
    // This prevents the AI speech from being inserted before the user's last words
    await waitForComplete()
    advanceRound()
  }, [handleStopSpeaking, waitForComplete, advanceRound])

  // ── Skip AI speech ──

  const handleSkipAI = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    // Resolve the pending audio promise so advanceRound can continue
    if (audioResolveRef.current) {
      audioResolveRef.current()
      audioResolveRef.current = null
    }
    setIsAISpeaking(false)
    setIsGeneratingAI(false)
  }, [])

  // ── Debate lifecycle ──

  const handleStartDebate = useCallback(() => {
    setIsDebating(true)
    setElapsedTime(0)
    debateStartTimeRef.current = Date.now()
    setCurrentRoundIndex(0)
    setRoundTimeLeft(DEBATE_ROUNDS[0].duration)
    setTranscript([])
    startMonitoring()
    // Fire-and-forget: AI researches the topic in the background
    research(currentTopic, userSide)
  }, [startMonitoring, research, currentTopic, userSide])

  const handleEndDebate = useCallback(() => {
    stopRecording()
    humeStopCapture()
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop())
      micStreamRef.current = null
      setMicStream(null)
    }

    const results = {
      topic: currentTopic,
      side: userSide,
      difficulty,
      durationSeconds: elapsedTime,
      wordsPerMinute: humeWpm,
      emotions: humeEmotions,
      transcript,
      debateId,
    }
    localStorage.setItem("dialex_debate_results", JSON.stringify(results))

    // Upload video recording for analytics pipeline
    const finalizeDebate = async () => {
      if (videoRecorderRef.current && videoRecorderRef.current.state !== "inactive") {
        await new Promise<void>((resolve) => {
          if (!videoRecorderRef.current) return resolve()
          videoRecorderRef.current.onstop = async () => {
            const blob = new Blob(videoChunksRef.current, { type: "video/webm" })
            if (blob.size > 0) {
              const formData = new FormData()
              formData.append("file", blob, `debate_${debateId}.webm`)
              // Send transcript alongside video so analytics has context
              // Compute offset between debate start and recording start
              // so timestamps are relative to the video's actual start
              const offsetMs = debateStartTimeRef.current - recordingStartTimeRef.current
              const offsetSec = Math.max(0, offsetMs / 1000)
              const transcriptData = transcriptRef.current.map((e) => ({
                speaker: e.speaker,
                text: e.text,
                timestamp: Math.round(e.timestamp + offsetSec),
              }))
              formData.append("transcript_json", JSON.stringify(transcriptData))
              try {
                await fetch(`${BACKEND_URL}/api/debate/${debateId}/upload-recording`, {
                  method: "POST",
                  body: formData,
                })
              } catch (err) {
                console.error("Failed to upload recording:", err)
              }
            }
            videoChunksRef.current = []
            resolve()
          }
          videoRecorderRef.current.stop()
        })
      }
      router.push("/debate/ai/results")
    }

    finalizeDebate()
  }, [stopRecording, humeStopCapture, currentTopic, userSide, difficulty, elapsedTime, humeWpm, humeEmotions, transcript, debateId, router])

  const handleRagSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      ragSearch(ragQuery, currentTopic)
    },
    [ragQuery, ragSearch, currentTopic],
  )

  // Timer color based on time remaining
  const timerColor =
    currentRound && currentRound.type === "user"
      ? roundTimeLeft <= 10
        ? "text-destructive"
        : roundTimeLeft <= 30
          ? "text-[oklch(0.75_0.15_45)]"
          : "text-foreground"
      : "text-foreground"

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
            <>
              {/* Round indicator */}
              <div className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2">
                <Timer className="size-4 text-accent" />
                <span className="text-sm font-medium">
                  {currentRound?.label ?? "Complete"}
                </span>
              </div>
              {/* Countdown timer for user rounds */}
              {currentRound && currentRound.type === "user" && (
                <div className={cn("flex items-center gap-2 rounded-full bg-secondary px-4 py-2", timerColor)}>
                  <Clock className="size-4" />
                  <span className="font-mono text-lg font-bold">{formatTime(roundTimeLeft)}</span>
                </div>
              )}
              {/* Total elapsed */}
              <div className="flex items-center gap-2 rounded-full bg-secondary px-3 py-2">
                <Clock className="size-3 text-muted-foreground" />
                <span className="font-mono text-xs text-muted-foreground">{formatTime(elapsedTime)}</span>
              </div>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={isDebating}>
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

            {/* Round structure preview */}
            <div className="space-y-3">
              <label className="text-sm font-medium">Debate Structure</label>
              <div className="grid grid-cols-3 gap-2">
                {DEBATE_ROUNDS.map((round, i) => (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg border border-border p-3 text-center",
                      round.type === "user" ? "bg-accent/5" : "bg-secondary/30",
                    )}
                  >
                    <div className="text-xs font-medium">{round.name}</div>
                    {round.duration > 0 && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        {formatTime(round.duration)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Note Parser Upload */}
            <div className="space-y-3">
              <label className="text-sm font-medium flex items-center gap-2">
                <FileText className="size-4" />
                Upload Prep Notes
                <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>

              {!notesFile ? (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-border p-8 transition-colors hover:border-accent hover:bg-accent/5">
                  <Upload className="size-8 text-muted-foreground" />
                  <div className="text-center">
                    <p className="text-sm font-medium">Upload a photo of your handwritten notes</p>
                    <p className="mt-1 text-xs text-muted-foreground">PNG, JPEG, or WebP up to 10 MB</p>
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleNoteUpload}
                  />
                </label>
              ) : (
                <div className="space-y-4">
                  {/* Image preview + status */}
                  <div className="flex items-start gap-4 rounded-lg border border-border p-4">
                    {notesPreviewUrl && (
                      <img
                        src={notesPreviewUrl}
                        alt="Uploaded notes"
                        className="size-20 rounded-md border border-border object-cover"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="truncate text-sm font-medium">{notesFile.name}</p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="shrink-0 size-8"
                          onClick={clearNotes}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {(notesFile.size / 1024).toFixed(0)} KB
                      </p>
                      {notesAnalyzing && (
                        <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                          <Loader2 className="size-4 animate-spin" />
                          Analyzing your notes with AI...
                        </div>
                      )}
                      {notesError && (
                        <div className="mt-2 flex items-center gap-2 text-sm text-destructive">
                          <AlertTriangle className="size-4 shrink-0" />
                          {notesError}
                        </div>
                      )}
                      {noteAnalysis && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "mt-2",
                            noteAnalysis.overall_preparedness === "well_prepared" &&
                              "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]",
                            noteAnalysis.overall_preparedness === "partially_prepared" &&
                              "border-[oklch(0.75_0.15_45)] text-[oklch(0.75_0.15_45)]",
                            noteAnalysis.overall_preparedness === "needs_more_prep" &&
                              "border-destructive text-destructive",
                          )}
                        >
                          {noteAnalysis.overall_preparedness === "well_prepared"
                            ? "Well Prepared"
                            : noteAnalysis.overall_preparedness === "partially_prepared"
                              ? "Partially Prepared"
                              : "Needs More Prep"}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Analysis results */}
                  {noteAnalysis && (
                    <div className="space-y-3">
                      {/* Coach Summary */}
                      <div className="rounded-lg bg-accent/5 border border-accent/20 p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Sparkles className="size-4 text-accent" />
                          <span className="text-sm font-medium">AI Coach Assessment</span>
                        </div>
                        <p className="text-sm leading-relaxed">{noteAnalysis.summary}</p>
                      </div>

                      {/* Strategy Feedback Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {noteAnalysis.feedback.map((fb, i) => (
                          <div
                            key={i}
                            className={cn(
                              "rounded-lg p-3 text-xs",
                              fb.rating === "strong" && "bg-[oklch(0.7_0.18_160/0.1)]",
                              fb.rating === "needs_work" && "bg-[oklch(0.75_0.15_45/0.1)]",
                              fb.rating === "missing" && "bg-destructive/10",
                            )}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-medium capitalize">
                                {fb.category.replace("_", " ")}
                              </span>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px]",
                                  fb.rating === "strong" &&
                                    "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]",
                                  fb.rating === "needs_work" &&
                                    "border-[oklch(0.75_0.15_45)] text-[oklch(0.75_0.15_45)]",
                                  fb.rating === "missing" &&
                                    "border-destructive text-destructive",
                                )}
                              >
                                {fb.rating === "needs_work"
                                  ? "Needs Work"
                                  : fb.rating === "missing"
                                    ? "Missing"
                                    : "Strong"}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">{fb.message}</p>
                          </div>
                        ))}
                      </div>

                      {/* Suggested Improvements */}
                      {noteAnalysis.suggested_improvements.length > 0 && (
                        <div className="rounded-lg border border-border p-4">
                          <span className="text-sm font-medium">Before You Start:</span>
                          <ul className="mt-2 space-y-1">
                            {noteAnalysis.suggested_improvements.map((tip, i) => (
                              <li
                                key={i}
                                className="flex items-start gap-2 text-xs text-muted-foreground"
                              >
                                <CheckCircle2 className="size-3 mt-0.5 shrink-0 text-accent" />
                                {tip}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <Button size="lg" className="w-full" onClick={handleStartDebate}>
              <Play className="mr-2 size-5" />
              Start Debate
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Main Debate Interface — 3-column: video+controls | transcript | AI sidebar */}
      {isDebating && (
        <div className="grid gap-6 lg:grid-cols-3 lg:h-[calc(100vh-10rem)]">
          {/* Left Column: Video + Waveform + Controls + WPM */}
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
                        : "border-destructive text-destructive",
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
                    onStreamReady={handleStreamReady}
                    className="absolute inset-0 size-full object-cover"
                  />
                </div>
              </CardContent>
            </Card>

            {/* WPM & Emotions from Hume */}
            <Card className="border-border bg-card shrink-0">
              <CardContent className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted-foreground">Voice Analysis</span>
                  {humeWpm > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {humeWpm} WPM
                    </Badge>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {humeEmotions.map((emotion) => (
                    <div key={emotion.name} className="flex items-center gap-2">
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span>{emotion.name}</span>
                          <span className="text-muted-foreground">{Math.round(emotion.value)}%</span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${emotion.value}%`,
                              backgroundColor: emotion.color,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Waveform & Controls */}
            <Card className="border-border bg-card shrink-0">
              <CardContent className="p-2 flex flex-col gap-2">
                <div className="h-4">
                  <AudioWaveform isActive={isSpeaking} stream={micStream} />
                </div>

                {/* AI speaking indicator */}
                {(isAISpeaking || isGeneratingAI) && (
                  <div className="flex items-center justify-center gap-2 py-2">
                    {isGeneratingAI ? (
                      <>
                        <Loader2 className="size-4 animate-spin text-accent" />
                        <span className="text-sm text-muted-foreground">AI is thinking...</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="size-4 text-accent animate-pulse" />
                        <span className="text-sm text-muted-foreground">AI is speaking...</span>
                        <Button variant="ghost" size="sm" onClick={handleSkipAI}>
                          <SkipForward className="size-3 mr-1" />
                          Skip
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {/* User turn controls */}
                {currentRound && currentRound.type === "user" && !isAISpeaking && (
                  <div className="flex items-center justify-center gap-4">
                    <Button
                      size="lg"
                      className={cn(
                        "size-14 rounded-full",
                        isSpeaking && "bg-destructive hover:bg-destructive/90",
                      )}
                      onClick={isSpeaking ? handleStopSpeaking : handleStartSpeaking}
                      disabled={roundTimeLeft === 0}
                    >
                      {isSpeaking ? <MicOff className="size-5" /> : <Mic className="size-5" />}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleEndTurn}
                      title="End your turn and let AI respond"
                    >
                      <SkipForward className="size-4 mr-1" />
                      End Turn
                    </Button>
                  </div>
                )}

                <Button variant="destructive" className="w-full shrink-0 h-9" onClick={handleEndDebate}>
                  <Flag className="mr-2 size-4" />
                  End Debate
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Middle Column: Transcript */}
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
              {transcript.length === 0 && !interimText && (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Mic className="size-8 text-muted-foreground/50 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    Press the microphone button to begin your opening statement.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    You have {formatTime(DEBATE_ROUNDS[0].duration)} for your opening.
                  </p>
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

          {/* Right Column: AI Tips + Evidence Search + Round Progress */}
          <div className="flex flex-col gap-3 overflow-y-auto h-full max-h-[calc(100vh-10rem)]">
            {/* Round Progress */}
            <Card className="border-border bg-card shrink-0">
              <CardHeader className="py-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Timer className="size-4 text-accent" />
                  Debate Rounds
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 pb-3">
                <div className="flex flex-col gap-1">
                  {DEBATE_ROUNDS.map((round, i) => (
                    <div
                      key={i}
                      className={cn(
                        "flex items-center justify-between rounded px-2 py-1 text-xs",
                        i === currentRoundIndex && "bg-accent/10 font-medium",
                        i < currentRoundIndex && "text-muted-foreground line-through",
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        {i < currentRoundIndex && <CheckCircle2 className="size-3 text-[oklch(0.7_0.18_160)]" />}
                        {i === currentRoundIndex && <Play className="size-3 text-accent" />}
                        {i > currentRoundIndex && <Clock className="size-3 text-muted-foreground" />}
                        {round.name}
                      </span>
                      {round.duration > 0 && (
                        <span className="text-muted-foreground">{formatTime(round.duration)}</span>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* AI Tips — powered by Gemini */}
            <Card className="border-border bg-card">
              <CardHeader className="py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="size-5 text-accent" />
                  AI Tips
                  {isAnalyzing && (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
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
                      Start speaking to receive real-time AI coaching tips.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Knowledge Retrieval (RAG) */}
            <Card className="border-border bg-card">
              <CardHeader className="py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="size-5 text-accent" />
                  Evidence Search
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-0">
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
                  <div className="max-h-48 space-y-2 overflow-y-auto">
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
                    Search for statistics, evidence, and facts to support your arguments.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Parsed Notes Reference */}
            {noteAnalysis && (
              <Card className="border-border bg-card">
                <CardHeader className="py-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="size-5 text-accent" />
                    Your Notes
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  {/* Argument checklist */}
                  <div className="max-h-48 space-y-2 overflow-y-auto">
                    {noteAnalysis.arguments.map((arg, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-border bg-secondary/30 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium leading-relaxed">
                            {arg.claim}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              "shrink-0 text-[10px]",
                              arg.strength === "strong" &&
                                "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]",
                              arg.strength === "moderate" &&
                                "border-[oklch(0.75_0.15_45)] text-[oklch(0.75_0.15_45)]",
                              arg.strength === "weak" &&
                                "border-destructive text-destructive",
                            )}
                          >
                            {arg.strength}
                          </Badge>
                        </div>
                        {arg.supporting_evidence.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5">
                            {arg.supporting_evidence.map((ev, j) => (
                              <li
                                key={j}
                                className="text-[10px] text-muted-foreground pl-2 border-l border-border"
                              >
                                {ev}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Raw transcription (expandable) */}
                  <details className="group">
                    <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
                      View full transcription
                    </summary>
                    <div className="mt-2 max-h-32 overflow-y-auto rounded-md bg-secondary/50 p-3">
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                        {noteAnalysis.transcription}
                      </p>
                    </div>
                  </details>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
