import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Trophy, TrendingUp, TrendingDown, Globe, Users, Medal } from "lucide-react"
import { cn } from "@/lib/utils"

interface LeaderboardPlayer {
  rank: number
  name: string
  avatar: string | null
  elo: number
  wins: number
  losses: number
  winRate: number
  country: string
  change: number
  tier: "grandmaster" | "master" | "expert" | "intermediate" | "beginner"
}

const leaderboardData: LeaderboardPlayer[] = [
  { rank: 1, name: "Sarah Mitchell", avatar: null, elo: 2340, wins: 234, losses: 56, winRate: 80.7, country: "US", change: 12, tier: "grandmaster" },
  { rank: 2, name: "James Chen", avatar: null, elo: 2285, wins: 198, losses: 67, winRate: 74.7, country: "UK", change: -5, tier: "grandmaster" },
  { rank: 3, name: "Maria Garcia", avatar: null, elo: 2201, wins: 312, losses: 98, winRate: 76.1, country: "ES", change: 8, tier: "master" },
  { rank: 4, name: "Alexander Kim", avatar: null, elo: 2156, wins: 167, losses: 54, winRate: 75.6, country: "KR", change: 15, tier: "master" },
  { rank: 5, name: "Emily Watson", avatar: null, elo: 2089, wins: 289, losses: 112, winRate: 72.1, country: "AU", change: -3, tier: "master" },
  { rank: 6, name: "Lucas Silva", avatar: null, elo: 2045, wins: 156, losses: 78, winRate: 66.7, country: "BR", change: 22, tier: "master" },
  { rank: 7, name: "Sophie Martin", avatar: null, elo: 1998, wins: 201, losses: 89, winRate: 69.3, country: "FR", change: 4, tier: "expert" },
  { rank: 8, name: "David Park", avatar: null, elo: 1956, wins: 178, losses: 95, winRate: 65.2, country: "CA", change: -8, tier: "expert" },
  { rank: 9, name: "Anna Kowalski", avatar: null, elo: 1923, wins: 134, losses: 67, winRate: 66.7, country: "PL", change: 11, tier: "expert" },
  { rank: 10, name: "Michael Brown", avatar: null, elo: 1891, wins: 223, losses: 134, winRate: 62.5, country: "US", change: 0, tier: "expert" },
  { rank: 11, name: "Alex Chen", avatar: null, elo: 1847, wins: 89, losses: 53, winRate: 62.7, country: "US", change: 23, tier: "expert" },
  { rank: 12, name: "Yuki Tanaka", avatar: null, elo: 1812, wins: 167, losses: 99, winRate: 62.8, country: "JP", change: -2, tier: "expert" },
  { rank: 13, name: "Carlos Rodriguez", avatar: null, elo: 1789, wins: 145, losses: 88, winRate: 62.2, country: "MX", change: 7, tier: "expert" },
  { rank: 14, name: "Emma Thompson", avatar: null, elo: 1756, wins: 98, losses: 67, winRate: 59.4, country: "UK", change: -11, tier: "intermediate" },
  { rank: 15, name: "Omar Hassan", avatar: null, elo: 1723, wins: 112, losses: 89, winRate: 55.7, country: "EG", change: 5, tier: "intermediate" },
]

const tiers = [
  { name: "Grandmaster", minElo: 2200, color: "oklch(0.8 0.15 85)", icon: "crown" },
  { name: "Master", minElo: 2000, color: "oklch(0.75 0 0)", icon: "star" },
  { name: "Expert", minElo: 1800, color: "oklch(0.65 0.2 280)", icon: "shield" },
  { name: "Intermediate", minElo: 1500, color: "oklch(0.7 0.18 160)", icon: "target" },
  { name: "Beginner", minElo: 0, color: "oklch(0.65 0.12 55)", icon: "user" },
]

const getTierColor = (tier: string) => {
  switch (tier) {
    case "grandmaster":
      return "text-[oklch(0.8_0.15_85)] bg-[oklch(0.8_0.15_85/0.1)]"
    case "master":
      return "text-[oklch(0.75_0_0)] bg-[oklch(0.75_0_0/0.1)]"
    case "expert":
      return "text-accent bg-accent/10"
    case "intermediate":
      return "text-[oklch(0.7_0.18_160)] bg-[oklch(0.7_0.18_160/0.1)]"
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
  const currentUserRank = 11 // Alex Chen's rank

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
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                  <Trophy className="size-6 text-[oklch(0.8_0.15_85)]" />
                </div>
                <div>
                  <div className="text-2xl font-bold">#{currentUserRank}</div>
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
                  <div className="text-2xl font-bold">1,847</div>
                  <div className="text-sm text-muted-foreground">Your ELO</div>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.7_0.18_160/0.1)]">
                  <TrendingUp className="size-6 text-[oklch(0.7_0.18_160)]" />
                </div>
                <div>
                  <div className="text-2xl font-bold">+23</div>
                  <div className="text-sm text-muted-foreground">This Week</div>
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
                  <div className="text-2xl font-bold">12,847</div>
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

        {/* Leaderboard Table */}
        <Tabs defaultValue="global" className="space-y-6">
          <TabsList>
            <TabsTrigger value="global">
              <Globe className="mr-2 size-4" />
              Global
            </TabsTrigger>
            <TabsTrigger value="country">
              <Users className="mr-2 size-4" />
              Country
            </TabsTrigger>
          </TabsList>

          <TabsContent value="global">
            <Card className="border-border bg-card">
              <CardContent className="p-0">
                {/* Table Header */}
                <div className="grid grid-cols-[60px_1fr_100px_100px_80px_80px] gap-4 border-b border-border px-6 py-3 text-sm font-medium text-muted-foreground">
                  <div>Rank</div>
                  <div>Player</div>
                  <div className="text-right">ELO</div>
                  <div className="text-right">Win Rate</div>
                  <div className="text-right">W/L</div>
                  <div className="text-right">Change</div>
                </div>

                {/* Table Body */}
                <div className="divide-y divide-border">
                  {leaderboardData.map((player) => (
                    <div
                      key={player.rank}
                      className={cn(
                        "grid grid-cols-[60px_1fr_100px_100px_80px_80px] items-center gap-4 px-6 py-4 transition-colors hover:bg-secondary/30",
                        player.rank === currentUserRank && "bg-accent/5 border-l-2 border-l-accent"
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
                          <AvatarImage src={player.avatar || undefined} />
                          <AvatarFallback className={getTierColor(player.tier)}>
                            {player.name.split(" ").map((n) => n[0]).join("")}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{player.name}</span>
                            {player.rank === currentUserRank && (
                              <Badge variant="outline" className="text-xs">You</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span>{player.country}</span>
                            <span className="text-xs">•</span>
                            <Badge variant="outline" className={cn("text-xs capitalize", getTierColor(player.tier))}>
                              {player.tier}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <span className="font-semibold">{player.elo}</span>
                      </div>
                      
                      <div className="text-right">
                        <span className="text-sm">{player.winRate}%</span>
                      </div>
                      
                      <div className="text-right text-sm text-muted-foreground">
                        {player.wins}/{player.losses}
                      </div>
                      
                      <div className="text-right">
                        {player.change > 0 ? (
                          <span className="flex items-center justify-end gap-1 text-[oklch(0.7_0.18_160)]">
                            <TrendingUp className="size-3" />
                            +{player.change}
                          </span>
                        ) : player.change < 0 ? (
                          <span className="flex items-center justify-end gap-1 text-destructive">
                            <TrendingDown className="size-3" />
                            {player.change}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="country">
            <Card className="border-border bg-card">
              <CardContent className="p-6 text-center text-muted-foreground">
                <Globe className="mx-auto mb-4 size-12 opacity-50" />
                <p>Country rankings show the top players from your region.</p>
                <p className="text-sm">Currently showing players from: United States</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
