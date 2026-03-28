"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AudioWaveform } from "@/components/audio-waveform";
import {
  EmotionIndicator,
  PacingIndicator,
} from "@/components/emotion-indicator";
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
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useLiveSession, EMOTION_COLORS } from "@/hooks/use-live-session";

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------

const topics = [
  "Artificial Intelligence should be strictly regulated by governments",
  "Universal Basic Income is necessary in the age of automation",
  "Social media does more harm than good to society",
  "Space exploration should be prioritized over solving Earth problems",
  "Cryptocurrencies should replace traditional currencies",
];

const difficulties = [
  { value: "easy", label: "Easy", description: "Basic arguments, slower pace" },
  {
    value: "medium",
    label: "Medium",
    description: "Balanced debate experience",
  },
  {
    value: "hard",
    label: "Hard",
    description: "Complex arguments, interruptions",
  },
  { value: "expert", label: "Expert", description: "Championship level AI" },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TranscriptEntry {
  id: number;
  speaker: "user" | "ai";
  text: string;
  timestamp: number;
  feedback?: {
    type: "good" | "suggestion" | "warning";
    message: string;
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function AIDebatePage() {
  // ── debate state ───────────────────────────────────────────────────────
  const [isDebating, setIsDebating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [difficulty, setDifficulty] = useState("medium");
  const [currentTopic, setCurrentTopic] = useState(topics[0]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [userSide, setUserSide] = useState<"for" | "against">("for");
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);

  // ── analysis sidebar state (populated from Hume in real-time) ──────────
  const [wordsPerMinute, setWordsPerMinute] = useState(145);
  const [gestureScore, setGestureScore] = useState(73);
  const [eyeContact, setEyeContact] = useState(68);
  const [displayEmotions, setDisplayEmotions] = useState([
    { name: "Confidence", value: 72, color: EMOTION_COLORS[0] },
    { name: "Conviction", value: 65, color: EMOTION_COLORS[1] },
    { name: "Calmness", value: 80, color: EMOTION_COLORS[2] },
    { name: "Engagement", value: 58, color: EMOTION_COLORS[3] },
  ]);

  // ── live streaming session ─────────────────────────────────────────────
  const session = useLiveSession();
  const isSpeaking = session.isRecording;

  // ── sync Hume emotions → sidebar in real-time ──────────────────────────
  useEffect(() => {
    if (session.emotions.length === 0) return;
    setDisplayEmotions(
      session.emotions.slice(0, 4).map((e, i) => ({
        name: e.name,
        value: Math.min(99, Math.round(e.score * 100)),
        color: EMOTION_COLORS[i] ?? EMOTION_COLORS[0],
      })),
    );
  }, [session.emotions]);

  // ── simulate WPM / visual scores while the user is speaking ───────────
  useEffect(() => {
    if (!isSpeaking) return;
    const id = setInterval(() => {
      setWordsPerMinute(130 + Math.floor(Math.random() * 40));
      setGestureScore(60 + Math.floor(Math.random() * 30));
      setEyeContact(55 + Math.floor(Math.random() * 35));
    }, 2_000);
    return () => clearInterval(id);
  }, [isSpeaking]);

  // ── debate timer ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!isDebating || isPaused) return;
    const id = setInterval(() => setElapsedTime((t) => t + 1), 1_000);
    return () => clearInterval(id);
  }, [isDebating, isPaused]);

  // ── helpers ────────────────────────────────────────────────────────────
  const formatTime = (s: number) =>
    `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  // ── handlers ──────────────────────────────────────────────────────────
  const handleStartDebate = useCallback(() => {
    setIsDebating(true);
    setElapsedTime(0);
    setTranscript([
      {
        id: 1,
        speaker: "ai",
        text: `Welcome to the debate. The topic is: "${currentTopic}". You are arguing ${userSide.toUpperCase()} this motion. Please begin your opening statement.`,
        timestamp: 0,
      },
    ]);
  }, [currentTopic, userSide]);

  const handleToggleSpeaking = useCallback(async () => {
    if (!isSpeaking) {
      // ── start a new speaking turn ──────────────────────────────────────
      session.reset();
      try {
        await session.start();
      } catch {
        // error is already set inside the hook
      }
    } else {
      // ── stop speaking, capture snapshot, then add to transcript ────────
      const snapshot = session.stop();

      const text = snapshot.finalTranscript.trim();
      if (!text) return;

      const topEmotion = snapshot.emotions[0];

      setTranscript((prev) => [
        ...prev,
        {
          id: prev.length + 1,
          speaker: "user",
          text,
          timestamp: elapsedTime,
          ...(topEmotion && {
            feedback: {
              type: "good" as const,
              message: `Strongest detected emotion: ${topEmotion.name} (${Math.round(topEmotion.score * 100)}%)`,
            },
          }),
        },
      ]);

      // Simulated AI rebuttal
      setTimeout(() => {
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "ai",
            text: "An interesting point. Could you elaborate on the broader implications and how existing legal frameworks would apply?",
            timestamp: elapsedTime + 5,
          },
        ]);
      }, 1_500);
    }
  }, [isSpeaking, elapsedTime, session]);

  const handleReset = useCallback(() => {
    session.stop();
    setIsDebating(false);
    setIsPaused(false);
    setElapsedTime(0);
    setTranscript([]);
  }, [session]);

  // ── render ─────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* ── Header ── */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">AI Debate Arena</h1>
          <p className="text-muted-foreground">
            Practice and improve with our adaptive AI
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isDebating && (
            <div className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2">
              <Clock className="size-4 text-muted-foreground" />
              <span className="font-mono font-medium">
                {formatTime(elapsedTime)}
              </span>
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
                    <div className="text-xs text-muted-foreground">
                      {d.description}
                    </div>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ── Pre-debate Setup ── */}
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
                        : "hover:bg-secondary/50",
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

      {/* ── Main Debate Interface ── */}
      {isDebating && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* ── Left: Controls + Transcript ── */}
          <div className="space-y-6 lg:col-span-2">
            {/* Topic Banner */}
            <Card className="border-border bg-card">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      Current Topic
                    </div>
                    <div className="mt-1 font-medium">{currentTopic}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* Connection status pill */}
                    <div
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs",
                        session.isConnected
                          ? "bg-[oklch(0.7_0.18_160/0.15)] text-[oklch(0.7_0.18_160)]"
                          : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {session.isConnected ? (
                        <Wifi className="size-3" />
                      ) : (
                        <WifiOff className="size-3" />
                      )}
                      {session.isConnected ? "Live" : "Offline"}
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
                </div>
              </CardContent>
            </Card>

            {/* Waveform & Mic Controls */}
            <Card className="border-border bg-card">
              <CardContent className="p-6">
                <div className="mb-6 h-24">
                  <AudioWaveform isActive={isSpeaking} />
                </div>

                {/* Live interim transcript (shown while speaking) */}
                {isSpeaking &&
                  (session.finalTranscript || session.interimTranscript) && (
                    <div className="mb-4 min-h-[2.5rem] rounded-lg border border-accent/30 bg-accent/5 px-4 py-2 text-sm leading-relaxed">
                      <span>{session.finalTranscript}</span>
                      {session.interimTranscript && (
                        <span className="text-muted-foreground">
                          {session.finalTranscript ? " " : ""}
                          {session.interimTranscript}
                        </span>
                      )}
                    </div>
                  )}

                <div className="flex items-center justify-center gap-4">
                  <Button variant="outline" size="icon" onClick={handleReset}>
                    <RotateCcw className="size-5" />
                  </Button>

                  <Button
                    size="lg"
                    className={cn(
                      "size-16 rounded-full transition-all",
                      isSpeaking && "bg-destructive hover:bg-destructive/90",
                      !isSpeaking &&
                        !session.isConnected &&
                        isSpeaking &&
                        "animate-pulse",
                    )}
                    onClick={handleToggleSpeaking}
                    disabled={false}
                  >
                    {/* Show a spinner only while the connection is being established */}
                    {!isSpeaking &&
                    session.isConnected === false &&
                    session.error === null ? (
                      <Mic className="size-6" />
                    ) : isSpeaking ? (
                      <MicOff className="size-6" />
                    ) : (
                      <Mic className="size-6" />
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setIsPaused((p) => !p)}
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
                    ? "Recording & analysing… click to stop"
                    : "Click the microphone to start speaking"}
                </p>

                {/* Error display */}
                {session.error && (
                  <p className="mt-2 text-center text-xs text-destructive">
                    {session.error}
                  </p>
                )}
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
                  <Badge variant="outline">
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
                          ? "ml-4 border-l-2 border-accent bg-accent/10"
                          : "mr-4 border-l-2 border-muted-foreground bg-secondary/50",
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
                              "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]",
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

          {/* ── Right: Analysis Sidebar ── */}
          <div className="space-y-6">
            {/* Real-time Analysis */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="size-5" />
                  Live Analysis
                  {isSpeaking && (
                    <span className="ml-auto flex items-center gap-1 text-xs font-normal text-[oklch(0.7_0.18_160)]">
                      <Loader2 className="size-3 animate-spin" />
                      Streaming
                    </span>
                  )}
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
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          Emotional Analysis
                        </span>
                        {isSpeaking && session.isConnected && (
                          <span className="text-xs text-[oklch(0.7_0.18_160)]">
                            Hume AI · live
                          </span>
                        )}
                      </div>
                      <EmotionIndicator emotions={displayEmotions} />
                    </div>
                  </TabsContent>

                  <TabsContent value="visual" className="mt-4 space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Hand className="size-4" />
                          Gesture Score
                        </span>
                        <span className="font-medium">{gestureScore}/100</span>
                      </div>
                      <Progress value={gestureScore} className="h-2" />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Eye className="size-4" />
                          Eye Contact
                        </span>
                        <span className="font-medium">{eyeContact}/100</span>
                      </div>
                      <Progress value={eyeContact} className="h-2" />
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/30 p-3">
                      <p className="text-xs text-muted-foreground">
                        Enable camera for real-time gesture and expression
                        analysis
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 w-full"
                      >
                        Enable Camera
                      </Button>
                    </div>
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
                    <span className="font-medium text-accent">Try this:</span>{" "}
                    Use the SEEC method (Statement, Explanation, Example,
                    Conclusion) for stronger arguments.
                  </p>
                </div>
                <div className="rounded-lg bg-secondary/50 p-3">
                  <p className="text-sm">
                    <span className="font-medium text-[oklch(0.75_0.15_45)]">
                      Watch out:
                    </span>{" "}
                    Your pace increases when making key points. Slow down for
                    emphasis.
                  </p>
                </div>
                <div className="rounded-lg bg-secondary/50 p-3">
                  <p className="text-sm">
                    <span className="font-medium text-[oklch(0.7_0.18_160)]">
                      Well done:
                    </span>{" "}
                    Great use of rhetorical questions in your opening!
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* End Debate */}
            <Card className="border-border bg-card">
              <CardContent className="p-4">
                <Button
                  variant="destructive"
                  className="w-full"
                  onClick={handleReset}
                >
                  End Debate
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
