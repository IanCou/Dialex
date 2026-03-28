"use client"

import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { SkillRadar } from "@/components/skill-radar"
import { 
  Mic, 
  Users, 
  Trophy, 
  TrendingUp, 
  TrendingDown,
  Clock,
  Target,
  Flame,
  ArrowRight,
  Play,
  Calendar,
  BarChart3,
  MessageSquare
} from "lucide-react"

// Mock data
const userData = {
  name: "Alex Chen",
  elo: 1847,
  rank: "Expert",
  rankProgress: 73,
  nextRank: "Master",
  eloToNextRank: 153,
  streak: 7,
  totalDebates: 142,
  wins: 89,
  winRate: 62.7,
  weeklyChange: +23,
  practiceHours: 48,
  improvementScore: 15.3,
}

const skillsData = [
  { label: "Argumentation", value: 82, maxValue: 100 },
  { label: "Rebuttals", value: 75, maxValue: 100 },
  { label: "Clarity", value: 88, maxValue: 100 },
  { label: "Evidence", value: 70, maxValue: 100 },
  { label: "Delivery", value: 78, maxValue: 100 },
  { label: "Structure", value: 85, maxValue: 100 },
]

const recentDebates = [
  {
    id: 1,
    opponent: "AI - Hard",
    topic: "AI should be regulated more strictly",
    result: "win",
    eloChange: +12,
    date: "2 hours ago",
    score: 78,
  },
  {
    id: 2,
    opponent: "Sarah M.",
    topic: "Universal Basic Income",
    result: "loss",
    eloChange: -8,
    date: "Yesterday",
    score: 65,
  },
  {
    id: 3,
    opponent: "AI - Medium",
    topic: "Space exploration priorities",
    result: "win",
    eloChange: +8,
    date: "2 days ago",
    score: 82,
  },
  {
    id: 4,
    opponent: "James K.",
    topic: "Climate policy approaches",
    result: "win",
    eloChange: +15,
    date: "3 days ago",
    score: 91,
  },
]

const weeklyPerformance = [
  { day: "Mon", debates: 3, avgScore: 72 },
  { day: "Tue", debates: 2, avgScore: 78 },
  { day: "Wed", debates: 4, avgScore: 81 },
  { day: "Thu", debates: 1, avgScore: 65 },
  { day: "Fri", debates: 3, avgScore: 85 },
  { day: "Sat", debates: 5, avgScore: 79 },
  { day: "Sun", debates: 2, avgScore: 88 },
]

const suggestions = [
  {
    icon: MessageSquare,
    title: "Improve Counter-Arguments",
    description: "Your rebuttals could use more structure. Try the SEEC method.",
    priority: "high",
  },
  {
    icon: Clock,
    title: "Manage Pacing Better",
    description: "Your speeches tend to speed up mid-argument. Practice pausing.",
    priority: "medium",
  },
  {
    icon: Target,
    title: "Strengthen Evidence",
    description: "Include more concrete examples and statistics in arguments.",
    priority: "medium",
  },
]

export default function DashboardPage() {
  const maxHeight = Math.max(...weeklyPerformance.map(d => d.avgScore))

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            Welcome back, {userData.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {"You're"} on a {userData.streak}-day debate streak. Keep it up!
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
                <p className="mt-1 text-3xl font-bold">{userData.elo}</p>
              </div>
              <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                <Trophy className="size-6 text-[oklch(0.8_0.15_85)]" />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              {userData.weeklyChange >= 0 ? (
                <TrendingUp className="size-4 text-[oklch(0.7_0.18_160)]" />
              ) : (
                <TrendingDown className="size-4 text-destructive" />
              )}
              <span className={userData.weeklyChange >= 0 ? "text-sm text-[oklch(0.7_0.18_160)]" : "text-sm text-destructive"}>
                {userData.weeklyChange >= 0 ? "+" : ""}{userData.weeklyChange} this week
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
                <p className="mt-1 text-3xl font-bold">{userData.winRate}%</p>
              </div>
              <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                <BarChart3 className="size-6 text-accent" />
              </div>
            </div>
            <div className="mt-4 text-sm text-muted-foreground">
              {userData.wins} wins / {userData.totalDebates} debates
            </div>
          </CardContent>
        </Card>

        {/* Streak Card */}
        <Card className="border-border bg-card">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Current Streak</p>
                <p className="mt-1 text-3xl font-bold">{userData.streak} days</p>
              </div>
              <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.75_0.15_45/0.1)]">
                <Flame className="size-6 text-[oklch(0.75_0.15_45)]" />
              </div>
            </div>
            <div className="mt-4 text-sm text-muted-foreground">
              Personal best: 14 days
            </div>
          </CardContent>
        </Card>

        {/* Rank Progress Card */}
        <Card className="border-border bg-card">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Rank Progress</p>
                <p className="mt-1 text-xl font-bold">{userData.rank}</p>
              </div>
              <Badge variant="outline" className="bg-accent/10 text-accent">
                {userData.eloToNextRank} to {userData.nextRank}
              </Badge>
            </div>
            <div className="mt-4">
              <Progress value={userData.rankProgress} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column - Skill Map & Weekly Performance */}
        <div className="space-y-6 lg:col-span-2">
          {/* Skill Map */}
          <Card className="border-border bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Skill Map</CardTitle>
                  <CardDescription>Your debate skill breakdown</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/history">
                    View Details
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col items-center gap-6 lg:flex-row lg:justify-between">
                <SkillRadar skills={skillsData} size={280} />
                <div className="grid w-full gap-3 lg:w-auto">
                  {skillsData.map((skill) => (
                    <div key={skill.label} className="flex items-center gap-3">
                      <div className="w-24 text-sm text-muted-foreground">{skill.label}</div>
                      <div className="flex-1 lg:w-32">
                        <Progress value={skill.value} className="h-2" />
                      </div>
                      <div className="w-8 text-right text-sm font-medium">{skill.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Weekly Performance */}
          <Card className="border-border bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Weekly Performance</CardTitle>
                  <CardDescription>Your debate scores this week</CardDescription>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="size-4" />
                  Last 7 days
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-end justify-between gap-2" style={{ height: 160 }}>
                {weeklyPerformance.map((day) => (
                  <div key={day.day} className="flex flex-1 flex-col items-center gap-2">
                    <div 
                      className="w-full rounded-t bg-accent/20 transition-all hover:bg-accent/30"
                      style={{ 
                        height: `${(day.avgScore / maxHeight) * 120}px`,
                        minHeight: 20
                      }}
                    >
                      <div 
                        className="h-full w-full rounded-t bg-accent"
                        style={{ height: `${(day.avgScore / 100) * 100}%` }}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground">{day.day}</div>
                    <div className="text-xs font-medium">{day.debates}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex justify-center gap-6 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <div className="size-3 rounded bg-accent" />
                  Score
                </div>
                <div className="flex items-center gap-2">
                  <div className="size-3 rounded bg-accent/20" />
                  Debates
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Recent Debates */}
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
                      <div className={debate.eloChange >= 0 ? "font-medium text-[oklch(0.7_0.18_160)]" : "font-medium text-destructive"}>
                        {debate.eloChange >= 0 ? "+" : ""}{debate.eloChange}
                      </div>
                      <div className="text-xs text-muted-foreground">{debate.date}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Suggestions & Quick Actions */}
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

          {/* AI Suggestions */}
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle>AI Suggestions</CardTitle>
              <CardDescription>Personalized improvement tips</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {suggestions.map((suggestion, index) => {
                const Icon = suggestion.icon
                return (
                  <div 
                    key={index}
                    className="rounded-lg border border-border bg-secondary/30 p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
                        suggestion.priority === "high" 
                          ? "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]"
                          : "bg-accent/10 text-accent"
                      }`}>
                        <Icon className="size-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{suggestion.title}</span>
                          {suggestion.priority === "high" && (
                            <Badge variant="outline" className="bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)] text-xs">
                              Priority
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {suggestion.description}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          {/* Improvement Score */}
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle>Monthly Improvement</CardTitle>
              <CardDescription>Based on AI analysis</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center">
                <div className="text-5xl font-bold text-[oklch(0.7_0.18_160)]">
                  +{userData.improvementScore}%
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Overall skill improvement this month
                </p>
                <div className="mt-4 grid grid-cols-2 gap-4 text-center">
                  <div className="rounded-lg bg-secondary/50 p-3">
                    <div className="text-lg font-semibold">{userData.practiceHours}h</div>
                    <div className="text-xs text-muted-foreground">Practice Time</div>
                  </div>
                  <div className="rounded-lg bg-secondary/50 p-3">
                    <div className="text-lg font-semibold">{userData.totalDebates}</div>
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
