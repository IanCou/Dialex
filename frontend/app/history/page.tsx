import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { 
  Mic, 
  Users, 
  TrendingUp, 
  TrendingDown, 
  Calendar,
  Clock,
  Target,
  Brain,
  BarChart3,
  ChevronRight,
  Filter
} from "lucide-react"
import { cn } from "@/lib/utils"

interface DebateHistory {
  id: number
  type: "ai" | "pvp"
  opponent: string
  topic: string
  result: "win" | "loss" | "draw"
  eloChange: number
  score: number
  date: string
  duration: string
  skills: {
    argumentation: number
    delivery: number
    evidence: number
    rebuttals: number
  }
}

const debateHistory: DebateHistory[] = [
  {
    id: 1,
    type: "ai",
    opponent: "AI - Hard",
    topic: "AI should be regulated more strictly",
    result: "win",
    eloChange: 12,
    score: 78,
    date: "2 hours ago",
    duration: "12:34",
    skills: { argumentation: 82, delivery: 75, evidence: 70, rebuttals: 80 }
  },
  {
    id: 2,
    type: "pvp",
    opponent: "Sarah M.",
    topic: "Universal Basic Income should be implemented globally",
    result: "loss",
    eloChange: -8,
    score: 65,
    date: "Yesterday",
    duration: "15:22",
    skills: { argumentation: 68, delivery: 72, evidence: 58, rebuttals: 62 }
  },
  {
    id: 3,
    type: "ai",
    opponent: "AI - Medium",
    topic: "Space exploration should be prioritized over ocean exploration",
    result: "win",
    eloChange: 8,
    score: 82,
    date: "2 days ago",
    duration: "10:45",
    skills: { argumentation: 85, delivery: 80, evidence: 78, rebuttals: 85 }
  },
  {
    id: 4,
    type: "pvp",
    opponent: "James K.",
    topic: "Climate policy should prioritize economic incentives over regulations",
    result: "win",
    eloChange: 15,
    score: 91,
    date: "3 days ago",
    duration: "18:12",
    skills: { argumentation: 92, delivery: 88, evidence: 90, rebuttals: 94 }
  },
  {
    id: 5,
    type: "ai",
    opponent: "AI - Easy",
    topic: "Social media does more harm than good",
    result: "win",
    eloChange: 5,
    score: 88,
    date: "4 days ago",
    duration: "8:30",
    skills: { argumentation: 88, delivery: 85, evidence: 82, rebuttals: 90 }
  },
  {
    id: 6,
    type: "pvp",
    opponent: "Emma T.",
    topic: "Cryptocurrency should be banned for environmental reasons",
    result: "loss",
    eloChange: -12,
    score: 58,
    date: "5 days ago",
    duration: "14:55",
    skills: { argumentation: 60, delivery: 55, evidence: 52, rebuttals: 65 }
  },
  {
    id: 7,
    type: "ai",
    opponent: "AI - Expert",
    topic: "Autonomous vehicles should be allowed on all public roads",
    result: "draw",
    eloChange: 0,
    score: 72,
    date: "1 week ago",
    duration: "20:00",
    skills: { argumentation: 75, delivery: 70, evidence: 68, rebuttals: 75 }
  },
]

const monthlyStats = {
  totalDebates: 28,
  wins: 18,
  losses: 8,
  draws: 2,
  avgScore: 76.4,
  eloChange: 47,
  totalTime: "6h 24m",
  improvement: 12.5,
}

export default function HistoryPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Debate History</h1>
            <p className="mt-2 text-muted-foreground">
              Review past debates and track your improvement
            </p>
          </div>
          <Button variant="outline">
            <Filter className="mr-2 size-4" />
            Filter
          </Button>
        </div>

        {/* Monthly Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">This Month</p>
                  <p className="mt-1 text-3xl font-bold">{monthlyStats.totalDebates}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <BarChart3 className="size-6 text-accent" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {monthlyStats.wins}W - {monthlyStats.losses}L - {monthlyStats.draws}D
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Avg Score</p>
                  <p className="mt-1 text-3xl font-bold">{monthlyStats.avgScore}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.7_0.18_160/0.1)]">
                  <Target className="size-6 text-[oklch(0.7_0.18_160)]" />
                </div>
              </div>
              <p className="mt-2 text-sm text-[oklch(0.7_0.18_160)]">
                +{monthlyStats.improvement}% from last month
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">ELO Change</p>
                  <p className="mt-1 text-3xl font-bold text-[oklch(0.7_0.18_160)]">+{monthlyStats.eloChange}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                  <TrendingUp className="size-6 text-[oklch(0.8_0.15_85)]" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                Current: 1,847
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Time Debating</p>
                  <p className="mt-1 text-3xl font-bold">{monthlyStats.totalTime}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                  <Clock className="size-6 text-muted-foreground" />
                </div>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                This month
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Tabs for different views */}
        <Tabs defaultValue="all" className="space-y-6">
          <TabsList>
            <TabsTrigger value="all">All Debates</TabsTrigger>
            <TabsTrigger value="ai">AI Practice</TabsTrigger>
            <TabsTrigger value="pvp">Ranked Matches</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="space-y-4">
            {debateHistory.map((debate) => (
              <Link key={debate.id} href={`/history/${debate.id}`}>
                <Card className="border-border bg-card transition-colors hover:bg-card/80">
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      {/* Result Icon */}
                      <div className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-full",
                        debate.result === "win" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                        debate.result === "loss" && "bg-destructive/10 text-destructive",
                        debate.result === "draw" && "bg-secondary text-muted-foreground"
                      )}>
                        {debate.result === "win" && <TrendingUp className="size-6" />}
                        {debate.result === "loss" && <TrendingDown className="size-6" />}
                        {debate.result === "draw" && <BarChart3 className="size-6" />}
                      </div>

                      {/* Main Content */}
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className={cn(
                            debate.type === "ai" ? "bg-accent/10 text-accent" : "bg-[oklch(0.8_0.15_85/0.1)] text-[oklch(0.8_0.15_85)]"
                          )}>
                            {debate.type === "ai" ? <Mic className="mr-1 size-3" /> : <Users className="mr-1 size-3" />}
                            {debate.type === "ai" ? "AI" : "PvP"}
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
                            {debate.date}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {debate.duration}
                          </span>
                        </div>
                      </div>

                      {/* Score & ELO */}
                      <div className="flex items-center gap-4 sm:flex-col sm:items-end">
                        <div className={cn(
                          "text-lg font-bold",
                          debate.eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                          debate.eloChange < 0 && "text-destructive"
                        )}>
                          {debate.eloChange > 0 ? "+" : ""}{debate.eloChange} ELO
                        </div>
                        <ChevronRight className="size-5 text-muted-foreground" />
                      </div>
                    </div>

                    {/* Skill Bars - Mobile hidden, Desktop visible */}
                    <div className="mt-4 hidden grid-cols-4 gap-4 border-t border-border pt-4 lg:grid">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Argumentation</span>
                          <span>{debate.skills.argumentation}</span>
                        </div>
                        <Progress value={debate.skills.argumentation} className="h-1.5" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Delivery</span>
                          <span>{debate.skills.delivery}</span>
                        </div>
                        <Progress value={debate.skills.delivery} className="h-1.5" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Evidence</span>
                          <span>{debate.skills.evidence}</span>
                        </div>
                        <Progress value={debate.skills.evidence} className="h-1.5" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Rebuttals</span>
                          <span>{debate.skills.rebuttals}</span>
                        </div>
                        <Progress value={debate.skills.rebuttals} className="h-1.5" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </TabsContent>

          <TabsContent value="ai" className="space-y-4">
            {debateHistory.filter(d => d.type === "ai").map((debate) => (
              <Link key={debate.id} href={`/history/${debate.id}`}>
                <Card className="border-border bg-card transition-colors hover:bg-card/80">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-full",
                        debate.result === "win" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                        debate.result === "loss" && "bg-destructive/10 text-destructive",
                        debate.result === "draw" && "bg-secondary text-muted-foreground"
                      )}>
                        <Mic className="size-6" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{debate.opponent}</span>
                          <Badge variant="outline">{debate.score}/100</Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground line-clamp-1">
                          {debate.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className={cn(
                          "font-bold",
                          debate.eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                          debate.eloChange < 0 && "text-destructive"
                        )}>
                          {debate.eloChange > 0 ? "+" : ""}{debate.eloChange}
                        </div>
                        <div className="text-xs text-muted-foreground">{debate.date}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </TabsContent>

          <TabsContent value="pvp" className="space-y-4">
            {debateHistory.filter(d => d.type === "pvp").map((debate) => (
              <Link key={debate.id} href={`/history/${debate.id}`}>
                <Card className="border-border bg-card transition-colors hover:bg-card/80">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-full",
                        debate.result === "win" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                        debate.result === "loss" && "bg-destructive/10 text-destructive",
                        debate.result === "draw" && "bg-secondary text-muted-foreground"
                      )}>
                        <Users className="size-6" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">vs {debate.opponent}</span>
                          <Badge variant="outline">{debate.score}/100</Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground line-clamp-1">
                          {debate.topic}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className={cn(
                          "font-bold",
                          debate.eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                          debate.eloChange < 0 && "text-destructive"
                        )}>
                          {debate.eloChange > 0 ? "+" : ""}{debate.eloChange}
                        </div>
                        <div className="text-xs text-muted-foreground">{debate.date}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
