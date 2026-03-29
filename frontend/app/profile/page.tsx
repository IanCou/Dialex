"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
  TrendingUp,
  Award,
  Target,
  Loader2,
  Check,
} from "lucide-react"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface Achievement {
  id: string
  name: string
  description: string
  earned: boolean
}

interface ProfileData {
  name: string
  email: string
  bio: string
  elo: number
  peak_elo: number
  wins: number
  losses: number
  total_debates: number
  win_rate: number
  streak: number
  longest_streak: number
  join_date: string | null
  achievements: Achievement[]
  skills: Record<string, number>
}

function getRank(elo: number) {
  if (elo >= 2200) return { name: "Grandmaster", next: null, progress: 100, target: 0 }
  if (elo >= 2000) return { name: "Master", next: "Grandmaster", progress: ((elo - 2000) / 200) * 100, target: 2200 }
  if (elo >= 1800) return { name: "Expert", next: "Master", progress: ((elo - 1800) / 200) * 100, target: 2000 }
  if (elo >= 1400) return { name: "Advanced", next: "Expert", progress: ((elo - 1400) / 400) * 100, target: 1800 }
  if (elo >= 1000) return { name: "Intermediate", next: "Advanced", progress: ((elo - 1000) / 400) * 100, target: 1400 }
  return { name: "Beginner", next: "Intermediate", progress: (elo / 1000) * 100, target: 1000 }
}

function formatJoinDate(isoStr: string | null): string {
  if (!isoStr) return "Unknown"
  try {
    const d = new Date(isoStr)
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" })
  } catch {
    return "Unknown"
  }
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Editable fields
  const [name, setName] = useState("")
  const [bio, setBio] = useState("")

  // Settings states (local-only for now)
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [matchNotifications, setMatchNotifications] = useState(true)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [autoRecord, setAutoRecord] = useState(true)
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(true)

  useEffect(() => {
    const userStr = localStorage.getItem("user")
    if (!userStr) {
      setLoading(false)
      return
    }
    try {
      const user = JSON.parse(userStr)
      fetch(`${API_URL}/api/history/profile/${encodeURIComponent(user.email)}`)
        .then(res => res.ok ? res.json() : null)
        .then((data: ProfileData | null) => {
          if (data) {
            setProfile(data)
            setName(data.name)
            setBio(data.bio || "")
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    } catch {
      setLoading(false)
    }
  }, [])

  const handleSave = async () => {
    if (!profile) return
    setSaving(true)
    setSaved(false)
    try {
      const res = await fetch(`${API_URL}/api/history/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: profile.email, name, bio }),
      })
      if (res.ok) {
        const updated = await res.json()
        setProfile(prev => prev ? { ...prev, name: updated.name, bio: updated.bio } : prev)
        // Update localStorage user name
        const userStr = localStorage.getItem("user")
        if (userStr) {
          const user = JSON.parse(userStr)
          user.name = updated.name
          localStorage.setItem("user", JSON.stringify(user))
        }
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
      }
    } catch { /* ignore */ }
    finally { setSaving(false) }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="flex items-center justify-center py-32">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="mb-4 text-2xl font-bold">Sign in to view your profile</h1>
          <p className="mb-8 text-muted-foreground">Your profile, stats, and achievements will appear here.</p>
          <Button asChild>
            <Link href="/login">Sign In</Link>
          </Button>
        </div>
      </div>
    )
  }

  const rank = getRank(profile.elo)
  const eloToNext = rank.target > 0 ? rank.target - profile.elo : 0

  const skillsData = Object.entries(profile.skills).map(([label, value]) => ({
    label,
    value,
    maxValue: 100,
  }))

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
                        <AvatarFallback className="bg-accent text-2xl text-accent-foreground">
                          {profile.name.split(" ").map(n => n[0]).join("")}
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
                      <h3 className="text-lg font-semibold">{profile.name}</h3>
                      <p className="text-sm text-muted-foreground">Member since {formatJoinDate(profile.join_date)}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge variant="outline" className="bg-accent/10 text-accent">
                          {rank.name}
                        </Badge>
                        <Badge variant="outline">
                          <Trophy className="mr-1 size-3 text-[oklch(0.8_0.15_85)]" />
                          {profile.elo} ELO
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
                        value={profile.email}
                        disabled
                        className="opacity-60"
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

                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : saved ? (
                      <Check className="mr-2 size-4" />
                    ) : (
                      <Save className="mr-2 size-4" />
                    )}
                    {saved ? "Saved" : "Save Changes"}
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
                      <div className="text-4xl font-bold">{profile.elo}</div>
                      <div className="text-sm text-muted-foreground">Current ELO</div>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Peak ELO</span>
                      <span className="font-medium">{profile.peak_elo}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Current Rank</span>
                      <Badge variant="outline" className="bg-accent/10 text-accent">
                        {rank.name}
                      </Badge>
                    </div>
                    {rank.next && (
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Progress to {rank.next}</span>
                          <span>{eloToNext} ELO</span>
                        </div>
                        <Progress value={rank.progress} className="h-2" />
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardHeader>
                    <CardTitle>Record</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <div className="text-2xl font-bold text-[oklch(0.7_0.18_160)]">{profile.wins}</div>
                        <div className="text-xs text-muted-foreground">Wins</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-destructive">{profile.losses}</div>
                        <div className="text-xs text-muted-foreground">Losses</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold">{profile.win_rate}%</div>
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
                  {profile.achievements.map((achievement) => (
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
                      <div className="text-2xl font-bold">{profile.total_debates}</div>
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
                      <div className="text-2xl font-bold">{profile.win_rate}%</div>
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
                      <div className="text-2xl font-bold">{profile.streak}</div>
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
                      <div className="text-2xl font-bold">{profile.longest_streak}</div>
                      <div className="text-sm text-muted-foreground">Best Streak</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {skillsData.length > 0 ? (
                <>
                  <Card className="border-border bg-card">
                    <CardHeader>
                      <CardTitle>Skill Distribution</CardTitle>
                      <CardDescription>Based on your last 10 reviewed debates</CardDescription>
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
                      {skillsData.map(({ label, value }) => (
                        <div key={label} className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span>{label}</span>
                            <span className="font-medium">{value}/100</span>
                          </div>
                          <Progress value={value} className="h-2" />
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </>
              ) : (
                <Card className="border-border bg-card lg:col-span-2">
                  <CardContent className="p-12 text-center text-muted-foreground">
                    <Mic className="mx-auto mb-4 size-12 opacity-50" />
                    <p className="text-lg font-medium">No skill data yet</p>
                    <p className="text-sm">Complete a few AI debates to see your skill breakdown here.</p>
                    <Button className="mt-4" asChild>
                      <Link href="/debate/ai">Start Practicing</Link>
                    </Button>
                  </CardContent>
                </Card>
              )}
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
