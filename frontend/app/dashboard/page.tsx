"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { 
  Mic, 
  Users, 
  Trophy, 
  TrendingUp, 
  TrendingDown,
  Flame,
  ArrowRight,
  Play,
  BarChart3,
  Loader2,
} from "lucide-react"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface DebateEntry {
  id: string
  topic: string
  opponent: string
  score: number
  elo_change: number
  result: string
  date: string
  difficulty: string
}

interface UserStats {
  name: string
  email: string
  elo: number
  wins: number
  losses: number
  total_debates: number
  win_rate: number
  debate_history: DebateEntry[]
}

function getRank(elo: number) {
  if (elo >= 2200) return { name: "Grandmaster", next: null, progress: 100 }
  if (elo >= 2000) return { name: "Master", next: "Grandmaster", progress: ((elo - 2000) / 200) * 100 }
  if (elo >= 1800) return { name: "Expert", next: "Master", progress: ((elo - 1800) / 200) * 100 }
  if (elo >= 1400) return { name: "Advanced", next: "Expert", progress: ((elo - 1400) / 400) * 100 }
  if (elo >= 1000) return { name: "Intermediate", next: "Advanced", progress: ((elo - 1000) / 400) * 100 }
  return { name: "Beginner", next: "Intermediate", progress: (elo / 1000) * 100 }
}

function timeAgo(dateStr: string): string {
  const now = new Date()
  const date = new Date(dateStr)
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return "Just now"
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return "Yesterday"
  return `${diffDays} days ago`
}

export default function DashboardPage() {
  const [stats, setStats] = useState<UserStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const userStr = localStorage.getItem("user")
    if (!userStr) {
      setLoading(false)
      return
    }
    try {
      const user = JSON.parse(userStr)
      fetch(`${API_URL}/api/history/user/${encodeURIComponent(user.email)}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data) setStats(data)
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    } catch {
      setLoading(false)
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="mb-4 text-2xl font-bold">Welcome to DebateArena</h1>
        <p className="mb-8 text-muted-foreground">Sign in to view your dashboard.</p>
        <Button asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </div>
    )
  }

  const rank = getRank(stats.elo)
  const recentDebates = stats.debate_history.slice(0, 5)
  const eloChanges = recentDebates.map(d => d.elo_change)
  const weeklyChange = eloChanges.reduce((a, b) => a + b, 0)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Welcome back, {stats.name.split(" ")[0]}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {stats.total_debates === 0
                ? "Start your first debate to begin tracking your progress!"
                : `You've completed ${stats.total_debates} debate${stats.total_debates !== 1 ? "s" : ""}. Keep it up!`}
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" asChild>
              <Link href="/debate/ai">
                <Mic className="mr-2 size-4" />
                Practice
              </Link>
            </Button>
            <Button asChild>
              <Link href="/debate/live">
                <Users className="mr-2 size-4" />
                Find Match
              </Link>
            </Button>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* ELO Card */}
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Current ELO</p>
                  <p className="mt-1 text-3xl font-bold">{stats.elo}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                  <Trophy className="size-6 text-[oklch(0.8_0.15_85)]" />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                {weeklyChange >= 0 ? (
                  <TrendingUp className="size-4 text-[oklch(0.7_0.18_160)]" />
                ) : (
                  <TrendingDown className="size-4 text-destructive" />
                )}
                <span className={weeklyChange >= 0 ? "text-sm text-[oklch(0.7_0.18_160)]" : "text-sm text-destructive"}>
                  {weeklyChange >= 0 ? "+" : ""}{weeklyChange} recent
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Win Rate Card */}
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Win Rate</p>
                  <p className="mt-1 text-3xl font-bold">{stats.win_rate}%</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <BarChart3 className="size-6 text-accent" />
                </div>
              </div>
              <div className="mt-4 text-sm text-muted-foreground">
                {stats.wins} wins / {stats.total_debates} debates
              </div>
            </CardContent>
          </Card>

          {/* Total Debates Card */}
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Debates</p>
                  <p className="mt-1 text-3xl font-bold">{stats.total_debates}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.75_0.15_45/0.1)]">
                  <Flame className="size-6 text-[oklch(0.75_0.15_45)]" />
                </div>
              </div>
              <div className="mt-4 text-sm text-muted-foreground">
                {stats.wins}W — {stats.losses}L
              </div>
            </CardContent>
          </Card>

          {/* Rank Progress Card */}
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Rank Progress</p>
                  <p className="mt-1 text-xl font-bold">{rank.name}</p>
                </div>
                {rank.next && (
                  <Badge variant="outline" className="bg-accent/10 text-accent">
                    Next: {rank.next}
                  </Badge>
                )}
              </div>
              <div className="mt-4">
                <Progress value={rank.progress} className="h-2" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Column - Recent Debates */}
          <div className="space-y-6 lg:col-span-2">
            <Card className="border-border bg-card">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Recent Debates</CardTitle>
                    <CardDescription>Your latest performances</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/history">
                      View All
                      <ArrowRight className="ml-2 size-4" />
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {recentDebates.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground">
                    <Mic className="mx-auto mb-4 size-10 opacity-50" />
                    <p>No debates yet. Start your first practice session!</p>
                    <Button className="mt-4" asChild>
                      <Link href="/debate/ai">Start Practicing</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recentDebates.map((debate) => (
                      <Link
                        key={debate.id}
                        href={`/history/${debate.id}`}
                        className="flex items-center gap-4 rounded-lg border border-border bg-secondary/30 p-4 transition-colors hover:bg-secondary/50"
                      >
                        <div className={`flex size-10 items-center justify-center rounded-full ${
                          debate.result === "win" 
                            ? "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]" 
                            : "bg-destructive/10 text-destructive"
                        }`}>
                          {debate.result === "win" ? (
                            <TrendingUp className="size-5" />
                          ) : (
                            <TrendingDown className="size-5" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{debate.opponent}</span>
                            <Badge variant="outline" className="text-xs">
                              {debate.score}/100
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-sm text-muted-foreground line-clamp-1">
                            {debate.topic}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className={debate.elo_change >= 0 ? "font-medium text-[oklch(0.7_0.18_160)]" : "font-medium text-destructive"}>
                            {debate.elo_change >= 0 ? "+" : ""}{debate.elo_change}
                          </div>
                          <div className="text-xs text-muted-foreground">{timeAgo(debate.date)}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Quick Actions */}
          <div className="space-y-6">
            {/* Quick Start */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle>Quick Start</CardTitle>
                <CardDescription>Jump into a debate</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button className="w-full justify-start" variant="outline" asChild>
                  <Link href="/debate/ai">
                    <Mic className="mr-3 size-5" />
                    <div className="text-left">
                      <div className="font-medium">Practice with AI</div>
                      <div className="text-xs text-muted-foreground">Improve at your pace</div>
                    </div>
                  </Link>
                </Button>
                <Button className="w-full justify-start" variant="outline" asChild>
                  <Link href="/debate/live">
                    <Users className="mr-3 size-5" />
                    <div className="text-left">
                      <div className="font-medium">Ranked Match</div>
                      <div className="text-xs text-muted-foreground">ELO at stake</div>
                    </div>
                  </Link>
                </Button>
                <Button className="w-full justify-start" variant="outline" asChild>
                  <Link href="/debate/live?mode=casual">
                    <Play className="mr-3 size-5" />
                    <div className="text-left">
                      <div className="font-medium">Casual Match</div>
                      <div className="text-xs text-muted-foreground">No pressure</div>
                    </div>
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* Stats Summary */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle>Performance Summary</CardTitle>
                <CardDescription>Based on your debate history</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center">
                  <div className="text-5xl font-bold text-[oklch(0.7_0.18_160)]">
                    {stats.elo}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {rank.name} rank
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-4 text-center">
                    <div className="rounded-lg bg-secondary/50 p-3">
                      <div className="text-lg font-semibold">{stats.wins}</div>
                      <div className="text-xs text-muted-foreground">Wins</div>
                    </div>
                    <div className="rounded-lg bg-secondary/50 p-3">
                      <div className="text-lg font-semibold">{stats.total_debates}</div>
                      <div className="text-xs text-muted-foreground">Total Debates</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
    </div>
  )
}
