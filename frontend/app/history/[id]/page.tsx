"use client"

import { useParams } from "next/navigation"
import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SkillRadar } from "@/components/skill-radar"
import { 
  ArrowLeft, 
  TrendingUp, 
  TrendingDown,
  Clock,
  Calendar,
  Target,
  Brain,
  MessageSquare,
  Lightbulb,
  AlertTriangle,
  CheckCircle2,
  Volume2,
  Hand,
  Eye,
  Play,
  Download,
  Share2
} from "lucide-react"
import { cn } from "@/lib/utils"

// Mock data for a single debate
const debateData = {
  id: 1,
  type: "ai" as const,
  opponent: "AI - Hard",
  topic: "AI should be regulated more strictly by governments",
  side: "for" as const,
  result: "win" as const,
  eloChange: 12,
  score: 78,
  date: "March 28, 2026 at 2:30 PM",
  duration: "12:34",
  skills: {
    argumentation: 82,
    delivery: 75,
    evidence: 70,
    rebuttals: 80,
    structure: 78,
    clarity: 85,
  },
  voiceAnalysis: {
    avgPace: 148,
    paceVariation: 15,
    fillerWords: 12,
    pauseUsage: 68,
    volumeConsistency: 82,
    emotionalRange: 65,
  },
  visualAnalysis: {
    eyeContact: 72,
    gestureScore: 68,
    posture: 85,
    facialExpression: 70,
  },
  transcript: [
    {
      id: 1,
      speaker: "ai" as const,
      text: "Welcome to the debate. The topic is: \"AI should be regulated more strictly by governments.\" You are arguing FOR this motion. Please begin your opening statement.",
      timestamp: "0:00",
    },
    {
      id: 2,
      speaker: "user" as const,
      text: "The rapid advancement of artificial intelligence presents unprecedented challenges that require governmental oversight. Without proper regulation, we risk allowing powerful technologies to develop without safeguards for privacy, employment, and democratic processes. Consider the recent incidents where AI systems have been used to spread misinformation at scale - this demonstrates the urgent need for regulatory frameworks.",
      timestamp: "0:15",
      analysis: {
        type: "good" as const,
        message: "Strong opening with clear thesis and relevant example",
      },
    },
    {
      id: 3,
      speaker: "ai" as const,
      text: "An interesting opening. However, I would argue that strict government regulation could stifle innovation and put us at a competitive disadvantage globally. The private sector has historically been better at self-regulation in emerging technologies. How do you respond to concerns about government overreach potentially hindering technological progress?",
      timestamp: "1:45",
    },
    {
      id: 4,
      speaker: "user" as const,
      text: "The notion that regulation stifles innovation is a common misconception. In fact, clear regulatory frameworks often encourage investment by reducing uncertainty. Look at the pharmaceutical industry - strict FDA regulations haven't prevented innovation, they've ensured that innovations are safe and effective. Similarly, AI regulation would provide guardrails that allow responsible development while protecting the public interest.",
      timestamp: "2:30",
      analysis: {
        type: "good" as const,
        message: "Excellent use of analogy to counter opponent's argument",
      },
    },
    {
      id: 5,
      speaker: "ai" as const,
      text: "The pharmaceutical analogy has its limits. Drug development timelines have increased dramatically due to regulation, and many argue this costs lives. AI development moves much faster than pharmaceuticals. By the time regulations are written, they may already be obsolete. Wouldn't a more agile, industry-led approach be more effective?",
      timestamp: "3:45",
    },
    {
      id: 6,
      speaker: "user" as const,
      text: "You raise a valid point about the pace of AI development, which actually strengthens my argument for proactive regulation rather than reactive measures. We should establish principles-based regulations that can adapt to technological changes, rather than prescriptive rules. The EU's AI Act provides a model for risk-based categorization that doesn't require constant updating.",
      timestamp: "4:30",
      analysis: {
        type: "suggestion" as const,
        message: "Good pivot, but could strengthen with more specific data",
      },
    },
  ],
  aiSuggestions: [
    {
      type: "strength",
      title: "Strong Argumentation",
      description: "Your use of analogies and examples was effective in making abstract concepts relatable.",
    },
    {
      type: "strength",
      title: "Good Structure",
      description: "Your arguments followed a clear logical progression with proper signposting.",
    },
    {
      type: "improvement",
      title: "Evidence Depth",
      description: "Consider including more specific statistics and studies to strengthen your claims.",
    },
    {
      type: "improvement",
      title: "Pacing Control",
      description: "Your speaking pace increased during rebuttals. Practice pausing for emphasis on key points.",
    },
    {
      type: "improvement",
      title: "Counter-Argument Depth",
      description: "When addressing opponent's points, dig deeper into why their reasoning may be flawed.",
    },
  ],
  notes: [
    { id: 1, text: "Remember to cite specific case studies next time", timestamp: "2:30" },
    { id: 2, text: "Good response to the innovation argument", timestamp: "3:00" },
  ],
}

export default function DebateDetailPage() {
  const params = useParams()
  
  const skillsData = [
    { label: "Argumentation", value: debateData.skills.argumentation, maxValue: 100 },
    { label: "Delivery", value: debateData.skills.delivery, maxValue: 100 },
    { label: "Evidence", value: debateData.skills.evidence, maxValue: 100 },
    { label: "Rebuttals", value: debateData.skills.rebuttals, maxValue: 100 },
    { label: "Structure", value: debateData.skills.structure, maxValue: 100 },
    { label: "Clarity", value: debateData.skills.clarity, maxValue: 100 },
  ]

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Back Button & Header */}
        <div className="mb-6">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link href="/history">
              <ArrowLeft className="mr-2 size-4" />
              Back to History
            </Link>
          </Button>
          
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold sm:text-3xl">Debate Analysis</h1>
                <Badge variant="outline" className={cn(
                  debateData.result === "win" && "border-[oklch(0.7_0.18_160)] bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                  debateData.result === "loss" && "border-destructive bg-destructive/10 text-destructive"
                )}>
                  {debateData.result === "win" ? "Victory" : "Defeat"}
                </Badge>
              </div>
              <p className="mt-2 text-muted-foreground line-clamp-2">{debateData.topic}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="size-4" />
                  {debateData.date}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="size-4" />
                  {debateData.duration}
                </span>
              </div>
            </div>
            
            <div className="flex gap-2">
              <Button variant="outline" size="sm">
                <Share2 className="mr-2 size-4" />
                Share
              </Button>
              <Button variant="outline" size="sm">
                <Download className="mr-2 size-4" />
                Export
              </Button>
            </div>
          </div>
        </div>

        {/* Score Overview */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Overall Score</p>
                  <p className="mt-1 text-3xl font-bold">{debateData.score}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                  <Target className="size-6 text-accent" />
                </div>
              </div>
              <Progress value={debateData.score} className="mt-4 h-2" />
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">ELO Change</p>
                  <p className={cn(
                    "mt-1 text-3xl font-bold",
                    debateData.eloChange > 0 && "text-[oklch(0.7_0.18_160)]",
                    debateData.eloChange < 0 && "text-destructive"
                  )}>
                    {debateData.eloChange > 0 ? "+" : ""}{debateData.eloChange}
                  </p>
                </div>
                <div className={cn(
                  "flex size-12 items-center justify-center rounded-full",
                  debateData.eloChange > 0 ? "bg-[oklch(0.7_0.18_160/0.1)]" : "bg-destructive/10"
                )}>
                  {debateData.eloChange > 0 ? (
                    <TrendingUp className="size-6 text-[oklch(0.7_0.18_160)]" />
                  ) : (
                    <TrendingDown className="size-6 text-destructive" />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Opponent</p>
                  <p className="mt-1 text-xl font-bold">{debateData.opponent}</p>
                </div>
                <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
                  <Brain className="size-6 text-muted-foreground" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Your Position</p>
                  <p className="mt-1 text-xl font-bold capitalize">{debateData.side} the Motion</p>
                </div>
                <Badge variant="outline" className={cn(
                  debateData.side === "for" 
                    ? "border-[oklch(0.7_0.18_160)] text-[oklch(0.7_0.18_160)]"
                    : "border-destructive text-destructive"
                )}>
                  {debateData.side === "for" ? "FOR" : "AGAINST"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Tabs */}
        <Tabs defaultValue="analysis" className="space-y-6">
          <TabsList>
            <TabsTrigger value="analysis">
              <Brain className="mr-2 size-4" />
              Analysis
            </TabsTrigger>
            <TabsTrigger value="transcript">
              <MessageSquare className="mr-2 size-4" />
              Transcript
            </TabsTrigger>
            <TabsTrigger value="suggestions">
              <Lightbulb className="mr-2 size-4" />
              AI Feedback
            </TabsTrigger>
          </TabsList>

          {/* Analysis Tab */}
          <TabsContent value="analysis" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Skill Radar */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Skill Breakdown</CardTitle>
                  <CardDescription>Performance across debate skills</CardDescription>
                </CardHeader>
                <CardContent>
                  <SkillRadar skills={skillsData} size={280} />
                </CardContent>
              </Card>

              {/* Skill Bars */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Detailed Scores</CardTitle>
                  <CardDescription>Individual skill ratings</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {Object.entries(debateData.skills).map(([skill, value]) => (
                    <div key={skill} className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="capitalize text-muted-foreground">{skill}</span>
                        <span className="font-medium">{value}/100</span>
                      </div>
                      <Progress value={value} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Voice Analysis */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Volume2 className="size-5" />
                    Voice Analysis
                  </CardTitle>
                  <CardDescription>Speaking patterns and delivery</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-lg bg-secondary/50 p-4">
                      <div className="text-2xl font-bold">{debateData.voiceAnalysis.avgPace}</div>
                      <div className="text-sm text-muted-foreground">Avg WPM</div>
                    </div>
                    <div className="rounded-lg bg-secondary/50 p-4">
                      <div className="text-2xl font-bold">{debateData.voiceAnalysis.fillerWords}</div>
                      <div className="text-sm text-muted-foreground">Filler Words</div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Pause Usage</span>
                        <span>{debateData.voiceAnalysis.pauseUsage}%</span>
                      </div>
                      <Progress value={debateData.voiceAnalysis.pauseUsage} className="h-2" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Volume Consistency</span>
                        <span>{debateData.voiceAnalysis.volumeConsistency}%</span>
                      </div>
                      <Progress value={debateData.voiceAnalysis.volumeConsistency} className="h-2" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Emotional Range</span>
                        <span>{debateData.voiceAnalysis.emotionalRange}%</span>
                      </div>
                      <Progress value={debateData.voiceAnalysis.emotionalRange} className="h-2" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Visual Analysis */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Eye className="size-5" />
                    Visual Analysis
                  </CardTitle>
                  <CardDescription>Body language and presence</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Eye className="size-4" />
                          Eye Contact
                        </span>
                        <span>{debateData.visualAnalysis.eyeContact}%</span>
                      </div>
                      <Progress value={debateData.visualAnalysis.eyeContact} className="h-2" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <Hand className="size-4" />
                          Gesture Score
                        </span>
                        <span>{debateData.visualAnalysis.gestureScore}%</span>
                      </div>
                      <Progress value={debateData.visualAnalysis.gestureScore} className="h-2" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Posture</span>
                        <span>{debateData.visualAnalysis.posture}%</span>
                      </div>
                      <Progress value={debateData.visualAnalysis.posture} className="h-2" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Facial Expression</span>
                        <span>{debateData.visualAnalysis.facialExpression}%</span>
                      </div>
                      <Progress value={debateData.visualAnalysis.facialExpression} className="h-2" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Transcript Tab */}
          <TabsContent value="transcript">
            <Card className="border-border bg-card">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Full Transcript</CardTitle>
                    <CardDescription>Complete debate with AI feedback annotations</CardDescription>
                  </div>
                  <Button variant="outline" size="sm">
                    <Play className="mr-2 size-4" />
                    Play Recording
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {debateData.transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        "rounded-lg p-4",
                        entry.speaker === "user"
                          ? "ml-4 border-l-2 border-accent bg-accent/5"
                          : "mr-4 border-l-2 border-muted-foreground bg-secondary/30"
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {entry.speaker === "user" ? "You" : "AI Opponent"}
                        </span>
                        <span className="text-xs text-muted-foreground">{entry.timestamp}</span>
                      </div>
                      <p className="text-sm leading-relaxed">{entry.text}</p>
                      {entry.analysis && (
                        <div className={cn(
                          "mt-3 flex items-start gap-2 rounded-md p-3 text-sm",
                          entry.analysis.type === "good" && "bg-[oklch(0.7_0.18_160/0.1)] text-[oklch(0.7_0.18_160)]",
                          entry.analysis.type === "suggestion" && "bg-[oklch(0.75_0.15_45/0.1)] text-[oklch(0.75_0.15_45)]"
                        )}>
                          {entry.analysis.type === "good" ? (
                            <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                          )}
                          <span>{entry.analysis.message}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* AI Suggestions Tab */}
          <TabsContent value="suggestions">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Strengths */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-[oklch(0.7_0.18_160)]">
                    <CheckCircle2 className="size-5" />
                    Strengths
                  </CardTitle>
                  <CardDescription>What you did well</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {debateData.aiSuggestions
                    .filter((s) => s.type === "strength")
                    .map((suggestion, index) => (
                      <div key={index} className="rounded-lg bg-[oklch(0.7_0.18_160/0.05)] p-4">
                        <h4 className="font-medium text-[oklch(0.7_0.18_160)]">{suggestion.title}</h4>
                        <p className="mt-1 text-sm text-muted-foreground">{suggestion.description}</p>
                      </div>
                    ))}
                </CardContent>
              </Card>

              {/* Areas for Improvement */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-[oklch(0.75_0.15_45)]">
                    <Lightbulb className="size-5" />
                    Areas to Improve
                  </CardTitle>
                  <CardDescription>Focus areas for next time</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {debateData.aiSuggestions
                    .filter((s) => s.type === "improvement")
                    .map((suggestion, index) => (
                      <div key={index} className="rounded-lg bg-[oklch(0.75_0.15_45/0.05)] p-4">
                        <h4 className="font-medium text-[oklch(0.75_0.15_45)]">{suggestion.title}</h4>
                        <p className="mt-1 text-sm text-muted-foreground">{suggestion.description}</p>
                      </div>
                    ))}
                </CardContent>
              </Card>

              {/* Practice Recommendations */}
              <Card className="border-border bg-card lg:col-span-2">
                <CardHeader>
                  <CardTitle>Recommended Practice</CardTitle>
                  <CardDescription>AI-generated exercises based on this debate</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-secondary/30 p-4">
                      <h4 className="font-medium">Evidence Workshop</h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Practice incorporating statistics and case studies into arguments.
                      </p>
                      <Button size="sm" className="mt-3 w-full">Start Exercise</Button>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/30 p-4">
                      <h4 className="font-medium">Pace Control</h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Work on maintaining consistent speaking pace during rebuttals.
                      </p>
                      <Button size="sm" className="mt-3 w-full">Start Exercise</Button>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/30 p-4">
                      <h4 className="font-medium">Deep Rebuttals</h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Practice analyzing and dismantling opponent arguments thoroughly.
                      </p>
                      <Button size="sm" className="mt-3 w-full">Start Exercise</Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
