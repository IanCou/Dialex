"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AudioWaveform } from "@/components/audio-waveform";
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
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLiveSession } from "@/hooks/use-live-session";

interface Player {
  id: string;
  name: string;
  avatar: string | null;
  elo: number;
  rank: string;
  country: string;
  winRate: number;
}

interface QueuedPlayer extends Player {
  queueTime: number;
}

const mockOpponents: QueuedPlayer[] = [
  {
    id: "1",
    name: "Sarah Mitchell",
    avatar: null,
    elo: 1823,
    rank: "Expert",
    country: "US",
    winRate: 64.2,
    queueTime: 45,
  },
  {
    id: "2",
    name: "James Chen",
    avatar: null,
    elo: 1901,
    rank: "Expert",
    country: "UK",
    winRate: 58.7,
    queueTime: 23,
  },
  {
    id: "3",
    name: "Maria Garcia",
    avatar: null,
    elo: 1756,
    rank: "Intermediate",
    country: "ES",
    winRate: 52.1,
    queueTime: 67,
  },
];

const currentUser: Player = {
  id: "user",
  name: "Alex Chen",
  avatar: null,
  elo: 1847,
  rank: "Expert",
  country: "US",
  winRate: 62.7,
};

const debateTopics = [
  "Remote work should become the default for office jobs",
  "Social media platforms should be held liable for user content",
  "Nuclear energy is essential for fighting climate change",
  "Voting should be mandatory in democratic countries",
  "Genetic engineering of humans should be permitted",
];

type MatchState = "idle" | "searching" | "found" | "debating" | "finished";

interface TranscriptEntry {
  id: number;
  speaker: "user" | "opponent";
  text: string;
  timestamp: number;
}

export default function LiveDebatePage() {
  const searchParams = useSearchParams();
  const isCasual = searchParams.get("mode") === "casual";

  const [matchState, setMatchState] = useState<MatchState>("idle");
  const [searchTime, setSearchTime] = useState(0);
  const [opponent, setOpponent] = useState<QueuedPlayer | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [userSide, setUserSide] = useState<"for" | "against" | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const session = useLiveSession();
  const isSpeaking = session.isRecording;
  const [currentSpeaker, setCurrentSpeaker] = useState<
    "user" | "opponent" | null
  >(null);
  const [userScore, setUserScore] = useState(0);
  const [opponentScore, setOpponentScore] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [eloChange, setEloChange] = useState(0);
  const [result, setResult] = useState<"win" | "loss" | "draw" | null>(null);

  // Search timer
  useEffect(() => {
    if (matchState === "searching") {
      const interval = setInterval(() => {
        setSearchTime((prev) => prev + 1);
      }, 1000);

      // Simulate finding opponent
      const timeout = setTimeout(
        () => {
          const randomOpponent =
            mockOpponents[Math.floor(Math.random() * mockOpponents.length)];
          setOpponent(randomOpponent);
          setMatchState("found");
        },
        3000 + Math.random() * 2000,
      );

      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
      };
    }
  }, [matchState]);

  // Debate timer
  useEffect(() => {
    if (matchState === "debating") {
      const interval = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [matchState]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleStartSearch = () => {
    setMatchState("searching");
    setSearchTime(0);
  };

  const handleCancelSearch = () => {
    setMatchState("idle");
    setSearchTime(0);
  };

  const handleAcceptMatch = () => {
    // Randomly assign topic and sides
    const topic = debateTopics[Math.floor(Math.random() * debateTopics.length)];
    const side = Math.random() > 0.5 ? "for" : "against";
    setSelectedTopic(topic);
    setUserSide(side);
    setMatchState("debating");
    setElapsedTime(0);
    setCurrentSpeaker("user");
    setTranscript([]);
  };

  const handleToggleSpeaking = async () => {
    if (!isSpeaking) {
      // ── start speaking turn ──────────────────────────────────────────────
      setCurrentSpeaker("user");
      session.reset();
      try {
        await session.start();
      } catch {
        // error is already set inside the hook
        setCurrentSpeaker(null);
      }
    } else {
      // ── stop speaking, use real transcript ───────────────────────────────
      const snapshot = session.stop();
      setCurrentSpeaker(null);

      const text = snapshot.finalTranscript.trim();
      if (text) {
        setTranscript((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            speaker: "user",
            text,
            timestamp: elapsedTime,
          },
        ]);
        setUserScore((prev) => prev + Math.floor(Math.random() * 15) + 5);
      }

      // Simulated opponent rebuttal
      setTimeout(() => {
        setCurrentSpeaker("opponent");
        setTimeout(() => {
          setTranscript((prev) => [
            ...prev,
            {
              id: prev.length + 1,
              speaker: "opponent",
              text: "While my opponent raises valid points, they fail to consider the long-term economic implications. Historical data suggests that such measures often lead to unintended consequences.",
              timestamp: elapsedTime + 3,
            },
          ]);
          setOpponentScore((prev) => prev + Math.floor(Math.random() * 15) + 5);
          setCurrentSpeaker(null);
        }, 4_000);
      }, 1_000);
    }
  };

  const handleEndDebate = () => {
    const finalUserScore = userScore;
    const finalOpponentScore = opponentScore;

    let debateResult: "win" | "loss" | "draw";
    let change: number;

    if (finalUserScore > finalOpponentScore) {
      debateResult = "win";
      change = Math.floor(15 + Math.random() * 10);
    } else if (finalUserScore < finalOpponentScore) {
      debateResult = "loss";
      change = -Math.floor(10 + Math.random() * 8);
    } else {
      debateResult = "draw";
      change = 0;
    }

    setResult(debateResult);
    setEloChange(isCasual ? 0 : change);
    setMatchState("finished");
  };

  const handlePlayAgain = () => {
    session.stop();
    setMatchState("idle");
    setOpponent(null);
    setSelectedTopic(null);
    setUserSide(null);
    setElapsedTime(0);
    setUserScore(0);
    setOpponentScore(0);
    setTranscript([]);
    setResult(null);
    setEloChange(0);
  };

  // Render based on state
  if (matchState === "idle") {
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
                  <AvatarImage src={currentUser.avatar || undefined} />
                  <AvatarFallback className="bg-accent text-accent-foreground">
                    {currentUser.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 text-left">
                  <div className="font-medium">{currentUser.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {currentUser.rank} - {currentUser.elo} ELO
                  </div>
                </div>
                <Badge variant="outline">{currentUser.winRate}% WR</Badge>
              </div>
            </div>

            <Button size="lg" className="w-full" onClick={handleStartSearch}>
              <Search className="mr-2 size-5" />
              Find Opponent
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (matchState === "searching") {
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

            <div className="mb-6 flex items-center justify-center gap-2 text-2xl font-mono font-bold">
              <Clock className="size-6 text-muted-foreground" />
              {formatTime(searchTime)}
            </div>

            <div className="mb-6 text-sm text-muted-foreground">
              ELO Range: {currentUser.elo - 100} - {currentUser.elo + 100}
            </div>

            <Button
              variant="outline"
              className="w-full"
              onClick={handleCancelSearch}
            >
              <X className="mr-2 size-4" />
              Cancel Search
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (matchState === "found" && opponent) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-2xl border-border bg-card">
          <CardContent className="p-8">
            <div className="mb-8 text-center">
              <Badge className="mb-4 bg-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]-foreground">
                Match Found!
              </Badge>
              <h2 className="text-2xl font-bold">Opponent Found</h2>
            </div>

            <div className="flex items-center justify-between gap-8">
              {/* You */}
              <div className="flex-1 text-center">
                <Avatar className="mx-auto size-20 ring-2 ring-accent ring-offset-2 ring-offset-background">
                  <AvatarImage src={currentUser.avatar || undefined} />
                  <AvatarFallback className="bg-accent text-lg text-accent-foreground">
                    {currentUser.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-3 font-semibold">{currentUser.name}</div>
                <div className="text-sm text-muted-foreground">
                  {currentUser.rank}
                </div>
                <div className="mt-1 text-lg font-bold">{currentUser.elo}</div>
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
                  <AvatarImage src={opponent.avatar || undefined} />
                  <AvatarFallback className="bg-destructive text-lg text-destructive-foreground">
                    {opponent.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-3 font-semibold">{opponent.name}</div>
                <div className="text-sm text-muted-foreground">
                  {opponent.rank}
                </div>
                <div className="mt-1 text-lg font-bold">{opponent.elo}</div>
              </div>
            </div>

            {!isCasual && (
              <div className="mt-6 rounded-lg bg-secondary/50 p-4 text-center">
                <div className="text-sm text-muted-foreground">
                  Potential ELO Change
                </div>
                <div className="flex items-center justify-center gap-6 mt-2">
                  <div className="flex items-center gap-2 text-[oklch(0.7_0.18_160)]">
                    <TrendingUp className="size-4" />
                    <span className="font-semibold">
                      Win: +
                      {Math.floor(15 + (opponent.elo - currentUser.elo) * 0.04)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-destructive">
                    <TrendingDown className="size-4" />
                    <span className="font-semibold">
                      Loss: -
                      {Math.floor(12 + (currentUser.elo - opponent.elo) * 0.04)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-8 flex gap-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={handleCancelSearch}
              >
                Decline
              </Button>
              <Button className="flex-1" onClick={handleAcceptMatch}>
                <Zap className="mr-2 size-4" />
                Accept Match
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (matchState === "debating" && opponent && selectedTopic && userSide) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Match Header */}
        <div className="mb-6 flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Avatar className="size-10 ring-2 ring-accent">
                <AvatarFallback className="bg-accent text-accent-foreground">
                  {currentUser.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </AvatarFallback>
              </Avatar>
              <div>
                <div className="font-medium">{currentUser.name}</div>
                <div className="text-xs text-muted-foreground">
                  {userScore} pts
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
                  {opponentScore} pts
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

          <Button variant="destructive" size="sm" onClick={handleEndDebate}>
            <Flag className="mr-2 size-4" />
            End Debate
          </Button>
        </div>

        {/* Topic */}
        <Card className="mb-6 border-border bg-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">
                  Debate Topic
                </div>
                <div className="mt-1 font-medium">{selectedTopic}</div>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  userSide === "for"
                    ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                    : "border-destructive text-destructive",
                )}
              >
                You: {userSide === "for" ? "For" : "Against"}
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
                        currentSpeaker === "user" && "animate-pulse bg-accent",
                        currentSpeaker === "opponent" &&
                          "animate-pulse bg-destructive",
                        !currentSpeaker && "bg-muted",
                      )}
                    />
                    <span className="text-sm font-medium">
                      {currentSpeaker === "user"
                        ? "You are speaking"
                        : currentSpeaker === "opponent"
                          ? `${opponent.name} is speaking`
                          : "Waiting for speaker..."}
                    </span>
                  </div>
                </div>

                <div className="mb-6 h-24">
                  <AudioWaveform
                    isActive={isSpeaking || currentSpeaker === "opponent"}
                  />
                </div>

                <div className="flex flex-col items-center gap-2">
                  {/* Live interim transcript while speaking */}
                  {isSpeaking &&
                    (session.finalTranscript || session.interimTranscript) && (
                      <div className="w-full rounded-lg border border-accent/30 bg-accent/5 px-4 py-2 text-sm leading-relaxed">
                        <span>{session.finalTranscript}</span>
                        {session.interimTranscript && (
                          <span className="text-muted-foreground">
                            {session.finalTranscript ? " " : ""}
                            {session.interimTranscript}
                          </span>
                        )}
                      </div>
                    )}

                  <Button
                    size="lg"
                    className={cn(
                      "size-16 rounded-full",
                      isSpeaking && "bg-destructive hover:bg-destructive/90",
                    )}
                    onClick={handleToggleSpeaking}
                    disabled={currentSpeaker === "opponent"}
                  >
                    {isSpeaking ? (
                      <MicOff className="size-6" />
                    ) : (
                      <Mic className="size-6" />
                    )}
                  </Button>

                  <p className="text-center text-xs text-muted-foreground">
                    {isSpeaking
                      ? "Recording & analysing… click to stop"
                      : currentSpeaker === "opponent"
                        ? `${opponent.name} is speaking…`
                        : "Click to speak"}
                  </p>

                  {session.error && (
                    <p className="text-center text-xs text-destructive">
                      {session.error}
                    </p>
                  )}
                </div>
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
                  {transcript.length === 0 ? (
                    <p className="text-center text-sm text-muted-foreground">
                      Click the microphone to begin speaking...
                    </p>
                  ) : (
                    transcript.map((entry) => (
                      <div
                        key={entry.id}
                        className={cn(
                          "rounded-lg p-4",
                          entry.speaker === "user"
                            ? "ml-4 border-l-2 border-accent bg-accent/10"
                            : "mr-4 border-l-2 border-destructive bg-destructive/10",
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium">
                            {entry.speaker === "user" ? "You" : opponent.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatTime(entry.timestamp)}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed">{entry.text}</p>
                      </div>
                    ))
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
                    <span>{currentUser.name}</span>
                    <span className="font-bold">{userScore}</span>
                  </div>
                  <Progress
                    value={(userScore / (userScore + opponentScore || 1)) * 100}
                    className="h-2"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>{opponent.name}</span>
                    <span className="font-bold">{opponentScore}</span>
                  </div>
                  <Progress
                    value={
                      (opponentScore / (userScore + opponentScore || 1)) * 100
                    }
                    className="h-2 [&>div]:bg-destructive"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle>Match Stats</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Zap className="size-4" />
                    Arguments Made
                  </span>
                  <span className="font-medium">
                    {transcript.filter((t) => t.speaker === "user").length}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Shield className="size-4" />
                    Rebuttals
                  </span>
                  <span className="font-medium">
                    {Math.floor(transcript.length / 2)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Target className="size-4" />
                    Points Scored
                  </span>
                  <span className="font-medium">{userScore}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (matchState === "finished" && opponent && result) {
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
                    {currentUser.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-2 font-medium">{currentUser.name}</div>
                <div className="text-2xl font-bold">{userScore}</div>
              </div>

              <div className="text-2xl font-bold text-muted-foreground">-</div>

              <div className="text-center">
                <Avatar className="mx-auto size-16 ring-2 ring-destructive">
                  <AvatarFallback className="bg-destructive text-destructive-foreground">
                    {opponent.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div className="mt-2 font-medium">{opponent.name}</div>
                <div className="text-2xl font-bold">{opponentScore}</div>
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
                  New Rating: {currentUser.elo + eloChange}
                </div>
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
    );
  }

  return null;
}
