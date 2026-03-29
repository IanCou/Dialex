import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { 
  Mic, 
  Users, 
  BarChart3, 
  Brain, 
  Trophy, 
  ArrowRight,
  Sparkles,
  Video,
  MessageSquare,
  TrendingUp
} from "lucide-react"

const features = [
  {
    icon: Mic,
    title: "AI Debate Partner",
    description: "Practice against our advanced AI that adapts to your skill level and provides real-time feedback."
  },
  {
    icon: Users,
    title: "Live PvP Debates",
    description: "Compete against debaters worldwide in ranked matches with our ELO rating system."
  },
  {
    icon: Brain,
    title: "Voice Analysis",
    description: "AI-powered analysis of your emotions, pacing, and delivery to perfect your technique."
  },
  {
    icon: Video,
    title: "Expression Tracking",
    description: "YOLO-based gesture and facial expression analysis for complete performance feedback."
  },
  {
    icon: MessageSquare,
    title: "Live Transcription",
    description: "Real-time speech-to-text with intelligent interruptions and counter-arguments."
  },
  {
    icon: TrendingUp,
    title: "Progress Tracking",
    description: "Detailed analytics dashboard showing your improvement over time across all skills."
  }
]

const stats = [
  { value: "50K+", label: "Active Debaters" },
  { value: "2M+", label: "Debates Completed" },
  { value: "89%", label: "Report Improvement" },
  { value: "4.9", label: "Average Rating" }
]

const topDebaters = [
  { rank: 1, name: "Sarah Mitchell", elo: 2340, country: "US" },
  { rank: 2, name: "James Chen", elo: 2285, country: "UK" },
  { rank: 3, name: "Maria Garcia", elo: 2201, country: "ES" },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <header className="relative overflow-hidden border-b border-border">
        {/* Subtle glow effect */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-1/2 left-1/2 size-[800px] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl" />
        </div>
        
        <nav className="relative mx-auto flex max-w-7xl items-center justify-between px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary">
              <Mic className="size-6 text-primary-foreground" />
            </div>
            <span className="text-2xl font-bold tracking-tight">DebateArena</span>
          </div>
          
          <div className="hidden items-center gap-6 md:flex">
            <Link href="#features" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Features
            </Link>
            <Link href="#leaderboard" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Leaderboard
            </Link>
            <Link href="/dashboard" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Dashboard
            </Link>
          </div>
          
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild className="hidden sm:inline-flex">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/dashboard">
                Get started
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
          </div>
        </nav>
        
        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 lg:px-8 lg:pb-28 lg:pt-24">
          <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/50 px-4 py-1.5 text-sm">
                <Sparkles className="size-4 text-accent" />
                <span>Powered by Advanced AI</span>
              </div>
              
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                <span className="text-balance">Master the art of</span>
                <br />
                <span className="text-balance text-accent">debate.</span>
              </h1>
              
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
                Compete in live debates against AI and real opponents. Track your ranking, analyze your performance, and become a world-class debater.
              </p>
              
              <div className="mt-8 flex flex-wrap gap-4">
                <Button size="lg" asChild>
                  <Link href="/debate/ai">
                    <Mic className="mr-2 size-5" />
                    Debate AI Now
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/debate/live">
                    <Users className="mr-2 size-5" />
                    Find Opponent
                  </Link>
                </Button>
              </div>
            </div>
            
            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-4">
              {stats.map((stat) => (
                <Card key={stat.label} className="border-border bg-card/50 backdrop-blur">
                  <CardContent className="p-6 text-center">
                    <div className="text-3xl font-bold sm:text-4xl">{stat.value}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{stat.label}</div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </header>
      
      {/* Features Section */}
      <section id="features" className="border-b border-border py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12 text-center lg:mb-16">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Everything you need to excel
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
              Advanced AI analysis meets competitive gaming. Track every aspect of your debate performance.
            </p>
          </div>
          
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <Card key={feature.title} className="group border-border bg-card/50 transition-all hover:border-accent/50 hover:bg-card">
                  <CardContent className="p-6">
                    <div className="mb-4 inline-flex size-12 items-center justify-center rounded-lg bg-secondary transition-colors group-hover:bg-accent/20">
                      <Icon className="size-6 text-accent" />
                    </div>
                    <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </section>
      
      {/* Leaderboard Preview */}
      <section id="leaderboard" className="border-b border-border py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 text-sm text-accent">
                <Trophy className="size-4" />
                Competitive Rankings
              </div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Climb the global leaderboard
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
                Our ELO-based ranking system, inspired by Chess.com, ensures fair matchmaking and tracks your progress against debaters worldwide.
              </p>
              
              <div className="mt-8 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="flex size-10 items-center justify-center rounded-full bg-secondary">
                    <BarChart3 className="size-5 text-accent" />
                  </div>
                  <div>
                    <div className="font-medium">Real-time ELO Updates</div>
                    <div className="text-sm text-muted-foreground">
                      See your rating change after every match
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex size-10 items-center justify-center rounded-full bg-secondary">
                    <Users className="size-5 text-accent" />
                  </div>
                  <div>
                    <div className="font-medium">Fair Matchmaking</div>
                    <div className="text-sm text-muted-foreground">
                      Compete against opponents at your skill level
                    </div>
                  </div>
                </div>
              </div>
              
              <Button className="mt-8" asChild>
                <Link href="/leaderboard">
                  View Full Leaderboard
                  <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
            </div>
            
            {/* Mini Leaderboard */}
            <Card className="border-border bg-card/50">
              <CardContent className="p-0">
                <div className="border-b border-border p-4">
                  <h3 className="font-semibold">Top Debaters</h3>
                </div>
                <div className="divide-y divide-border">
                  {topDebaters.map((debater) => (
                    <div key={debater.rank} className="flex items-center gap-4 p-4">
                      <div className={`flex size-8 items-center justify-center rounded-full font-bold ${
                        debater.rank === 1 ? "bg-[oklch(0.8_0.15_85/0.2)] text-[oklch(0.8_0.15_85)]" :
                        debater.rank === 2 ? "bg-[oklch(0.75_0_0/0.2)] text-[oklch(0.75_0_0)]" :
                        "bg-[oklch(0.65_0.12_55/0.2)] text-[oklch(0.65_0.12_55)]"
                      }`}>
                        {debater.rank}
                      </div>
                      <div className="flex-1">
                        <div className="font-medium">{debater.name}</div>
                        <div className="text-sm text-muted-foreground">{debater.country}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">{debater.elo}</div>
                        <div className="text-xs text-muted-foreground">ELO</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
      
      {/* CTA Section */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8 sm:p-12 lg:p-16">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -right-20 -top-20 size-64 rounded-full bg-accent/10 blur-3xl" />
              <div className="absolute -bottom-20 -left-20 size-64 rounded-full bg-accent/5 blur-3xl" />
            </div>
            
            <div className="relative text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to become a master debater?
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">
                Join thousands of debaters improving their skills every day. Start with an AI debate or jump straight into competitive matches.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4">
                <Button size="lg" asChild>
                  <Link href="/dashboard">
                    Start Your Journey
                    <ArrowRight className="ml-2 size-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
      
      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary">
                <Mic className="size-5 text-primary-foreground" />
              </div>
              <span className="font-semibold">Dialex</span>
            </div>
            
            {/* Powered By Sponsors */}
            <div className="text-center">
              <p className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Powered By
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                {[
                  "MongoDB",
                  "Google Gemini",
                  "ElevenLabs",
                  "MBZUAI IFM (K2)",
                  "Polymarket",
                  "Hume AI",
                  "Lava",
                ].map((sponsor) => (
                  <span
                    key={sponsor}
                    className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {sponsor}
                  </span>
                ))}
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              Built for YHack 2026 — Master the art of debate with AI.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
