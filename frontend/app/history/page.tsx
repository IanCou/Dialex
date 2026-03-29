"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { 
  Mic, 
  TrendingUp, 
  TrendingDown, 
  Calendar,
  Clock,
  Target,
  BarChart3,
  ChevronRight,
  Loader2,
} from "lucide-react"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface DebateEntry {
  id: string
  topic: string
  side: string
  difficulty: string
  opponent: string
  score: number
  elo_before: number
  elo_after: number
  elo_change: number
  result: string
  duration_seconds: number
  date: string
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
  if (diffDays < 7) return `${diffDays} days ago`
  return `${Math.floor(diffDays / 7)}w ago`
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export default function HistoryPage() {
  const [history, setHistory] = useState<DebateEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [userElo, setUserElo] = useState(0)

  useEffect(() => {
    const userStr = localStorage.getItem("user")
    if (!userStr) {
      setLoading(false)
      return
    }
    try {
      const user = JSON.parse(userStr)
      setUserElo(user.elo || 0)
      fetch(`${API_URL}/api/history/list/${encodeURIComponent(user.email)}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data?.history) setHistory(data.history)
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    } catch {
      setLoading(false)
    }
  }, [])

  const totalDebates = history.length
  const wins = history.filter(d => d.result === "win").length
  const losses = history.filter(d => d.result === "loss").length
  const avgScore = totalDebates > 0 ? Math.round(history.reduce((a, d) => a + d.score, 0) / totalDebates) : 0
  const eloChange = history.length > 0 ? history.reduce((a, d) => a + d.elo_change, 0) : 0
  const totalSeconds = history.reduce((a, d) => a + (d.duration_seconds || 0), 0)
  const totalMins = Math.floor(totalSeconds / 60)
  const totalTimeStr = totalMins >= 60 ? `${Math.floor(totalMins / 60)}h ${totalMins % 60}m` : `${totalMins}m`

  const renderDebateCard = (debate: DebateEntry) => (
    <Link
      key={debate.id}
      href={`/history/${debate.id}`}
      onClick={() => {
        localStorage.setItem(`dialex_history_${debate.id}`, JSON.stringify(debate))
      }}
      className="block"
    >
    <Card className="border-border bg-card transition-colors hover:bg-card/80 cursor-pointer">
      <CardContent className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {/* Result Icon */}
          <div className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-full",
            debate.result === "win" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
            debate.result === "loss" && "bg-destructive/10 text-destructive",
          )}>
            {debate.result === "win" && <TrendingUp className="size-6" />}
            {debate.result === "loss" && <TrendingDown className="size-6" />}
          </div>

          {/* Main Content */}
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="bg-accent/10 text-accent">
                <Mic className="mr-1 size-3" />
                AI
              </Badge>
              <span className="font-medium">vs {debate.opponent}</span>
              <Badge variant="outline">{debate.score}/100</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground line-clamp-1">
              {debate.topic}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="size-3" />
                {timeAgo(debate.date)}
              </span>
              {debate.duration_seconds > 0 && (
                <span className="flex items-center gap-1">
                  <Clock className="size-3" />
                  {formatDuration(debate.duration_seconds)}
                </span>
              )}
            </div>
          </div>

          {/* Score & ELO */}
          <div className="flex items-center gap-4 sm:flex-col sm:items-end">
            <div className={cn(
              "text-lg font-bold",
              debate.elo_change > 0 && "text-[oklch(0.7_0.18_160)]",
              debate.elo_change < 0 && "text-destructive"
            )}>
              {debate.elo_change > 0 ? "+" : ""}{debate.elo_change} ELO
            </div>
            <ChevronRight className="size-5 text-muted-foreground" />
          </div>
        </div>
      </CardContent>
    </Card>
    </Link>
  )

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Debate History</h1>
          <p className="mt-2 text-muted-foreground">
            Review past debates and track your improvement
          </p>
        </div>

        {/* Stats Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Debates</p>
                  <p className="mt-1 text-3xl font-bold">{totalDebates}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <BarChart3 className="size-6 text-accent" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {wins}W — {losses}L
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Avg Score</p>
                  <p className="mt-1 text-3xl font-bold">{avgScore}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.7_0.18_160/0.1)]">
                  <Target className="size-6 text-[oklch(0.7_0.18_160)]" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">ELO Change</p>
                  <p className={cn(
                    "mt-1 text-3xl font-bold",
                    eloChange >= 0 ? "text-[oklch(0.7_0.18_160)]" : "text-destructive"
                  )}>
                    {eloChange >= 0 ? "+" : ""}{eloChange}
                  </p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                  <TrendingUp className="size-6 text-[oklch(0.8_0.15_85)]" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Current: {userElo}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Time Debating</p>
                  <p className="mt-1 text-3xl font-bold">{totalTimeStr}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                  <Clock className="size-6 text-muted-foreground" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : history.length === 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="p-12 text-center text-muted-foreground">
              <Mic className="mx-auto mb-4 size-12 opacity-50" />
              <p className="text-lg font-medium">No debate history yet</p>
              <p className="text-sm mb-4">Complete your first AI debate to start tracking your progress.</p>
              <Button asChild>
                <Link href="/debate/ai">Start Practicing</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="all" className="space-y-6">
            <TabsList>
              <TabsTrigger value="all">All Debates ({totalDebates})</TabsTrigger>
              <TabsTrigger value="wins">Wins ({wins})</TabsTrigger>
              <TabsTrigger value="losses">Losses ({losses})</TabsTrigger>
            </TabsList>

            <TabsContent value="all" className="space-y-4">
              {history.map(renderDebateCard)}
            </TabsContent>

            <TabsContent value="wins" className="space-y-4">
              {history.filter(d => d.result === "win").map(renderDebateCard)}
            </TabsContent>

            <TabsContent value="losses" className="space-y-4">
              {history.filter(d => d.result === "loss").map(renderDebateCard)}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  )
}
