"use client"

import { useEffect, useState } from "react"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Trophy, TrendingUp, Users, Medal, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface LeaderboardPlayer {
  rank: number
  name: string
  email: string
  elo: number
  wins: number
  losses: number
}

const tiers = [
  { name: "Grandmaster", minElo: 2200, color: "oklch(0.8 0.15 85)" },
  { name: "Master", minElo: 2000, color: "oklch(0.75 0 0)" },
  { name: "Expert", minElo: 1800, color: "oklch(0.65 0.2 280)" },
  { name: "Advanced", minElo: 1400, color: "oklch(0.7 0.18 160)" },
  { name: "Intermediate", minElo: 1000, color: "oklch(0.65 0.12 220)" },
  { name: "Beginner", minElo: 0, color: "oklch(0.65 0.12 55)" },
]

function getTier(elo: number) {
  for (const tier of tiers) {
    if (elo >= tier.minElo) return tier.name.toLowerCase()
  }
  return "beginner"
}

const getTierColor = (tier: string) => {
  switch (tier) {
    case "grandmaster":
      return "text-[oklch(0.8_0.15_85)] bg-[oklch(0.8_0.15_85/0.1)]"
    case "master":
      return "text-[oklch(0.75_0_0)] bg-[oklch(0.75_0_0/0.1)]"
    case "expert":
      return "text-accent bg-accent/10"
    case "advanced":
      return "text-[oklch(0.7_0.18_160)] bg-[oklch(0.7_0.18_160/0.1)]"
    case "intermediate":
      return "text-[oklch(0.65_0.12_220)] bg-[oklch(0.65_0.12_220/0.1)]"
    default:
      return "text-[oklch(0.65_0.12_55)] bg-[oklch(0.65_0.12_55/0.1)]"
  }
}

const getRankStyle = (rank: number) => {
  if (rank === 1) return "bg-[oklch(0.8_0.15_85/0.2)] text-[oklch(0.8_0.15_85)] font-bold"
  if (rank === 2) return "bg-[oklch(0.75_0_0/0.2)] text-[oklch(0.75_0_0)] font-bold"
  if (rank === 3) return "bg-[oklch(0.65_0.12_55/0.2)] text-[oklch(0.65_0.12_55)] font-bold"
  return "bg-secondary text-muted-foreground"
}

export default function LeaderboardPage() {
  const [players, setPlayers] = useState<LeaderboardPlayer[]>([])
  const [loading, setLoading] = useState(true)
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null)

  useEffect(() => {
    const userStr = localStorage.getItem("user")
    if (userStr) {
      try {
        const user = JSON.parse(userStr)
        setCurrentUserEmail(user.email)
      } catch { /* ignore */ }
    }

    fetch(`${API_URL}/api/history/leaderboard`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.leaderboard) setPlayers(data.leaderboard)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const currentUserRank = players.find(p => p.email === currentUserEmail)?.rank ?? null

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Global Leaderboard</h1>
          <p className="mt-2 text-muted-foreground">
            Top debaters ranked by ELO rating
          </p>
        </div>

        {/* Stats Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                  <Trophy className="size-6 text-[oklch(0.8_0.15_85)]" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{currentUserRank ? `#${currentUserRank}` : "—"}</div>
                  <div className="text-sm text-muted-foreground">Your Rank</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <Medal className="size-6 text-accent" />
                </div>
                <div>
                  <div className="text-2xl font-bold">
                    {players.find(p => p.email === currentUserEmail)?.elo ?? "—"}
                  </div>
                  <div className="text-sm text-muted-foreground">Your ELO</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                  <Users className="size-6 text-muted-foreground" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{players.length}</div>
                  <div className="text-sm text-muted-foreground">Total Players</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tier Legend */}
        <Card className="mb-8 border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Ranking Tiers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              {tiers.map((tier) => (
                <div key={tier.name} className="flex items-center gap-2">
                  <div 
                    className="size-3 rounded-full" 
                    style={{ backgroundColor: tier.color }}
                  />
                  <span className="text-sm">
                    {tier.name} ({tier.minElo}+)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="size-8 animate-spin text-muted-foreground" />
          </div>
        ) : players.length === 0 ? (
          <Card className="border-border bg-card">
            <CardContent className="p-12 text-center text-muted-foreground">
              <Trophy className="mx-auto mb-4 size-12 opacity-50" />
              <p className="text-lg font-medium">No players yet</p>
              <p className="text-sm">Be the first to complete a debate and appear on the leaderboard!</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border bg-card">
            <CardContent className="p-0">
              {/* Table Header */}
              <div className="grid grid-cols-[60px_1fr_100px_80px_80px] gap-4 border-b border-border px-6 py-3 text-sm font-medium text-muted-foreground">
                <div>Rank</div>
                <div>Player</div>
                <div className="text-right">ELO</div>
                <div className="text-right">Win Rate</div>
                <div className="text-right">W/L</div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-border">
                {players.map((player) => {
                  const tier = getTier(player.elo)
                  const total = player.wins + player.losses
                  const winRate = total > 0 ? ((player.wins / total) * 100).toFixed(1) : "0.0"
                  const isCurrentUser = player.email === currentUserEmail

                  return (
                    <div
                      key={player.email}
                      className={cn(
                        "grid grid-cols-[60px_1fr_100px_80px_80px] items-center gap-4 px-6 py-4 transition-colors hover:bg-secondary/30",
                        isCurrentUser && "bg-accent/5 border-l-2 border-l-accent"
                      )}
                    >
                      <div>
                        <div className={cn(
                          "flex size-8 items-center justify-center rounded-full text-sm",
                          getRankStyle(player.rank)
                        )}>
                          {player.rank}
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3">
                        <Avatar className="size-10">
                          <AvatarFallback className={getTierColor(tier)}>
                            {player.name.split(" ").map((n) => n[0]).join("")}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{player.name}</span>
                            {isCurrentUser && (
                              <Badge variant="outline" className="text-xs">You</Badge>
                            )}
                          </div>
                          <Badge variant="outline" className={cn("text-xs capitalize", getTierColor(tier))}>
                            {tier}
                          </Badge>
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <span className="font-semibold">{player.elo}</span>
                      </div>
                      
                      <div className="text-right">
                        <span className="text-sm">{winRate}%</span>
                      </div>
                      
                      <div className="text-right text-sm text-muted-foreground">
                        {player.wins}/{player.losses}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
