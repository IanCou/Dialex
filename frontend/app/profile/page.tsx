"use client"

import { useState } from "react"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { SkillRadar } from "@/components/skill-radar"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { 
  User,
  Settings,
  Trophy,
  BarChart3,
  Bell,
  Shield,
  Palette,
  Volume2,
  Camera,
  Save,
  Mic,
  Users,
  TrendingUp,
  Calendar,
  Award,
  Target
} from "lucide-react"
import { cn } from "@/lib/utils"

const userData = {
  name: "Alex Chen",
  email: "alex.chen@example.com",
  avatar: null,
  bio: "Competitive debater and public speaking enthusiast. Always looking to improve.",
  country: "US",
  joinDate: "January 2025",
  elo: 1847,
  rank: "Expert",
  peakElo: 1892,
  totalDebates: 142,
  wins: 89,
  losses: 53,
  winRate: 62.7,
  streak: 7,
  longestStreak: 14,
  achievements: [
    { id: 1, name: "First Victory", description: "Win your first debate", earned: true, date: "Jan 15, 2025" },
    { id: 2, name: "Streak Master", description: "Win 10 debates in a row", earned: true, date: "Feb 8, 2025" },
    { id: 3, name: "Expert Rank", description: "Reach Expert rank (1800+ ELO)", earned: true, date: "Mar 1, 2025" },
    { id: 4, name: "Century", description: "Complete 100 debates", earned: true, date: "Mar 15, 2025" },
    { id: 5, name: "Master Rank", description: "Reach Master rank (2000+ ELO)", earned: false, date: null },
    { id: 6, name: "Grandmaster", description: "Reach Grandmaster rank (2200+ ELO)", earned: false, date: null },
  ],
  skills: {
    argumentation: 82,
    delivery: 75,
    evidence: 70,
    rebuttals: 80,
    structure: 78,
    clarity: 85,
  },
}

export default function ProfilePage() {
  const [name, setName] = useState(userData.name)
  const [email, setEmail] = useState(userData.email)
  const [bio, setBio] = useState(userData.bio)
  
  // Settings states
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [matchNotifications, setMatchNotifications] = useState(true)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [autoRecord, setAutoRecord] = useState(true)
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(true)

  const skillsData = [
    { label: "Argumentation", value: userData.skills.argumentation, maxValue: 100 },
    { label: "Delivery", value: userData.skills.delivery, maxValue: 100 },
    { label: "Evidence", value: userData.skills.evidence, maxValue: 100 },
    { label: "Rebuttals", value: userData.skills.rebuttals, maxValue: 100 },
    { label: "Structure", value: userData.skills.structure, maxValue: 100 },
    { label: "Clarity", value: userData.skills.clarity, maxValue: 100 },
  ]

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Tabs defaultValue="profile" className="space-y-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold">Account</h1>
              <p className="mt-2 text-muted-foreground">
                Manage your profile and preferences
              </p>
            </div>
            <TabsList>
              <TabsTrigger value="profile">
                <User className="mr-2 size-4" />
                Profile
              </TabsTrigger>
              <TabsTrigger value="stats">
                <BarChart3 className="mr-2 size-4" />
                Stats
              </TabsTrigger>
              <TabsTrigger value="settings">
                <Settings className="mr-2 size-4" />
                Settings
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Profile Tab */}
          <TabsContent value="profile" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Profile Card */}
              <Card className="border-border bg-card lg:col-span-2">
                <CardHeader>
                  <CardTitle>Profile Information</CardTitle>
                  <CardDescription>Update your personal details</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center gap-6">
                    <div className="relative">
                      <Avatar className="size-24">
                        <AvatarImage src={userData.avatar || undefined} />
                        <AvatarFallback className="bg-accent text-2xl text-accent-foreground">
                          {userData.name.split(" ").map(n => n[0]).join("")}
                        </AvatarFallback>
                      </Avatar>
                      <Button 
                        size="icon" 
                        variant="outline" 
                        className="absolute -bottom-2 -right-2 size-8 rounded-full"
                      >
                        <Camera className="size-4" />
                      </Button>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold">{userData.name}</h3>
                      <p className="text-sm text-muted-foreground">Member since {userData.joinDate}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge variant="outline" className="bg-accent/10 text-accent">
                          {userData.rank}
                        </Badge>
                        <Badge variant="outline">
                          <Trophy className="mr-1 size-3 text-[oklch(0.8_0.15_85)]" />
                          {userData.elo} ELO
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Display Name</Label>
                      <Input 
                        id="name" 
                        value={name} 
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input 
                        id="email" 
                        type="email"
                        value={email} 
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bio">Bio</Label>
                    <Input 
                      id="bio" 
                      value={bio} 
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell us about yourself..."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <Select defaultValue={userData.country}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select country" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="US">United States</SelectItem>
                        <SelectItem value="UK">United Kingdom</SelectItem>
                        <SelectItem value="CA">Canada</SelectItem>
                        <SelectItem value="AU">Australia</SelectItem>
                        <SelectItem value="DE">Germany</SelectItem>
                        <SelectItem value="FR">France</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button>
                    <Save className="mr-2 size-4" />
                    Save Changes
                  </Button>
                </CardContent>
              </Card>

              {/* Quick Stats */}
              <div className="space-y-6">
                <Card className="border-border bg-card">
                  <CardHeader>
                    <CardTitle>Ranking</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="text-center">
                      <div className="text-4xl font-bold">{userData.elo}</div>
                      <div className="text-sm text-muted-foreground">Current ELO</div>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Peak ELO</span>
                      <span className="font-medium">{userData.peakElo}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Current Rank</span>
                      <Badge variant="outline" className="bg-accent/10 text-accent">
                        {userData.rank}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Progress to Master</span>
                        <span>153 ELO</span>
                      </div>
                      <Progress value={73} className="h-2" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardHeader>
                    <CardTitle>Record</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <div className="text-2xl font-bold text-[oklch(0.7_0.18_160)]">{userData.wins}</div>
                        <div className="text-xs text-muted-foreground">Wins</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-destructive">{userData.losses}</div>
                        <div className="text-xs text-muted-foreground">Losses</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{userData.winRate}%</div>
                        <div className="text-xs text-muted-foreground">Win Rate</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Achievements */}
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="size-5 text-[oklch(0.8_0.15_85)]" />
                  Achievements
                </CardTitle>
                <CardDescription>Milestones and accomplishments</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {userData.achievements.map((achievement) => (
                    <div
                      key={achievement.id}
                      className={cn(
                        "rounded-lg border p-4 transition-colors",
                        achievement.earned
                          ? "border-[oklch(0.8_0.15_85/0.3)] bg-[oklch(0.8_0.15_85/0.05)]"
                          : "border-border bg-secondary/30 opacity-60"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-full",
                          achievement.earned
                            ? "bg-[oklch(0.8_0.15_85/0.2)] text-[oklch(0.8_0.15_85)]"
                            : "bg-secondary text-muted-foreground"
                        )}>
                          <Award className="size-5" />
                        </div>
                        <div>
                          <h4 className="font-medium">{achievement.name}</h4>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {achievement.description}
                          </p>
                          {achievement.earned && achievement.date && (
                            <p className="mt-1 text-xs text-[oklch(0.8_0.15_85)]">
                              Earned {achievement.date}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Stats Tab */}
          <TabsContent value="stats" className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-border bg-card">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="flex size-12 items-center justify-center rounded-full bg-accent/10">
                      <Mic className="size-6 text-accent" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold">{userData.totalDebates}</div>
                      <div className="text-sm text-muted-foreground">Total Debates</div>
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
                      <div className="text-2xl font-bold">{userData.winRate}%</div>
                      <div className="text-sm text-muted-foreground">Win Rate</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border bg-card">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.75_0.15_45/0.1)]">
                      <Target className="size-6 text-[oklch(0.75_0.15_45)]" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold">{userData.streak}</div>
                      <div className="text-sm text-muted-foreground">Current Streak</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border bg-card">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="flex size-12 items-center justify-center rounded-full bg-[oklch(0.8_0.15_85/0.1)]">
                      <Trophy className="size-6 text-[oklch(0.8_0.15_85)]" />
                    </div>
                    <div>
                      <div className="text-2xl font-bold">{userData.longestStreak}</div>
                      <div className="text-sm text-muted-foreground">Best Streak</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Skill Distribution</CardTitle>
                  <CardDescription>Your debate skill breakdown</CardDescription>
                </CardHeader>
                <CardContent className="flex justify-center">
                  <SkillRadar skills={skillsData} size={300} />
                </CardContent>
              </Card>

              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle>Detailed Skills</CardTitle>
                  <CardDescription>Performance in each area</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {Object.entries(userData.skills).map(([skill, value]) => (
                    <div key={skill} className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="capitalize">{skill}</span>
                        <span className="font-medium">{value}/100</span>
                      </div>
                      <Progress value={value} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Notifications */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="size-5" />
                    Notifications
                  </CardTitle>
                  <CardDescription>Manage how you receive updates</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">Email Notifications</div>
                      <div className="text-sm text-muted-foreground">
                        Receive updates about your debates
                      </div>
                    </div>
                    <Switch 
                      checked={emailNotifications} 
                      onCheckedChange={setEmailNotifications}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">Match Notifications</div>
                      <div className="text-sm text-muted-foreground">
                        Get notified when opponents are found
                      </div>
                    </div>
                    <Switch 
                      checked={matchNotifications} 
                      onCheckedChange={setMatchNotifications}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Audio & Recording */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Volume2 className="size-5" />
                    Audio & Recording
                  </CardTitle>
                  <CardDescription>Sound and recording preferences</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">Sound Effects</div>
                      <div className="text-sm text-muted-foreground">
                        Play sounds during debates
                      </div>
                    </div>
                    <Switch 
                      checked={soundEnabled} 
                      onCheckedChange={setSoundEnabled}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">Auto-Record Debates</div>
                      <div className="text-sm text-muted-foreground">
                        Automatically save debate recordings
                      </div>
                    </div>
                    <Switch 
                      checked={autoRecord} 
                      onCheckedChange={setAutoRecord}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Privacy */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="size-5" />
                    Privacy
                  </CardTitle>
                  <CardDescription>Control your visibility</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">Show on Leaderboard</div>
                      <div className="text-sm text-muted-foreground">
                        Display your profile publicly
                      </div>
                    </div>
                    <Switch 
                      checked={showOnLeaderboard} 
                      onCheckedChange={setShowOnLeaderboard}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Appearance */}
              <Card className="border-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Palette className="size-5" />
                    Appearance
                  </CardTitle>
                  <CardDescription>Customize your experience</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Theme</Label>
                    <Select defaultValue="dark">
                      <SelectTrigger>
                        <SelectValue placeholder="Select theme" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="dark">Dark</SelectItem>
                        <SelectItem value="light">Light</SelectItem>
                        <SelectItem value="system">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Danger Zone */}
            <Card className="border-destructive/50 bg-card">
              <CardHeader>
                <CardTitle className="text-destructive">Danger Zone</CardTitle>
                <CardDescription>Irreversible actions</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="font-medium">Delete Account</div>
                  <div className="text-sm text-muted-foreground">
                    Permanently delete your account and all data
                  </div>
                </div>
                <Button variant="destructive">Delete Account</Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
