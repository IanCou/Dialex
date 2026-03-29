"use client"

import { useParams } from "next/navigation"
import { getBackendUrl } from "@/lib/config"
import { useAnalytics, FeedbackItem } from "@/hooks/use-analytics"
import { VideoPlayer } from "@/components/review/VideoPlayer"
import { FeedbackTimeline } from "@/components/review/FeedbackTimeline"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertCircle, Brain, CheckCircle2, Loader2, Sparkles, Trophy } from "lucide-react"
import { useState, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import Link from "next/link"

export default function ReviewPage() {
  const params = useParams()
  const debateId = params.id as string
  const { data, error } = useAnalytics(debateId)
  const [currentTime, setCurrentTime] = useState(0)
  const seekVideoRef = useRef<((time: number) => void) | null>(null)

  const handleFeedbackClick = useCallback((item: FeedbackItem) => {
    const timeInSeconds = item.timestamp_ms / 1000
    seekVideoRef.current?.(timeInSeconds)
  }, [])

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="size-12 text-destructive" />
        <h2 className="text-2xl font-bold">Failed to load analytics</h2>
        <p className="text-muted-foreground">{error}</p>
        <Button asChild>
          <Link href="/dashboard">Back to Dashboard</Link>
        </Button>
      </div>
    )
  }

  if (!data || data.status === "pending" || data.status === "processing") {
    return (
      <div className="container py-8 max-w-6xl space-y-8">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <h1 className="text-4xl font-extrabold tracking-tight">Debate Analysis</h1>
            <p className="text-lg text-muted-foreground animate-pulse">Our AI is analyzing your performance...</p>
          </div>
          <Loader2 className="size-8 animate-spin text-accent" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            <Skeleton className="aspect-video w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-full min-h-[500px] w-full rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container py-8 max-w-7xl space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-6 bg-background/50 backdrop-blur-sm sticky top-0 z-20">
        <div className="space-y-1">
          <div className="flex items-center gap-2 mb-1">
             <div className="bg-accent/10 text-accent p-1.5 rounded-lg">
                <Brain className="size-6" />
             </div>
             <h1 className="text-3xl font-black italic uppercase tracking-tighter">Debate Review</h1>
          </div>
          <p className="text-muted-foreground font-medium">Session ID: <span className="font-mono text-foreground/70">{debateId}</span></p>
        </div>
        
        <div className="flex items-center gap-3">
          <Button variant="outline" asChild className="rounded-full px-6 border-2 hover:bg-accent/10">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
          <Button variant="outline" asChild className="rounded-full px-6 border-2 hover:bg-accent/10">
            <Link href="/debate/ai/results">Back to Results</Link>
          </Button>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Panel: Video & Summary */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-6">
          <div className="sticky top-28">
            {data.video_url ? (
              <VideoPlayer 
                url={`${getBackendUrl()}${data.video_url}`}
                feedbackItems={data.feedback_items}
                onTimeUpdate={setCurrentTime}
                onSeekRef={seekVideoRef}
              />
            ) : (
              <Card className="aspect-video flex items-center justify-center bg-muted border-dashed border-2">
                <p className="text-muted-foreground">Video recording not available</p>
              </Card>
            )}
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
               <Card className="bg-gradient-to-br from-blue-500/5 to-accent/5 border-accent/20 shadow-sm transition-all hover:shadow-md hover:border-accent/40">
                  <CardContent className="pt-4 pb-4">
                     <div className="flex items-center gap-2 mb-1 text-blue-500">
                       <Sparkles className="size-4" />
                       <span className="text-xs font-bold uppercase tracking-wider">Insights</span>
                     </div>
                     <div className="text-2xl font-black italic">{data.feedback_items.length}<span className="text-sm font-normal text-muted-foreground ml-1">found</span></div>
                  </CardContent>
               </Card>
               <Card className="bg-gradient-to-br from-purple-500/5 to-pink-500/5 border-purple-500/20 shadow-sm transition-all hover:shadow-md hover:border-purple-500/40">
                  <CardContent className="pt-4 pb-4">
                     <div className="flex items-center gap-2 mb-1 text-purple-500">
                       <CheckCircle2 className="size-4" />
                       <span className="text-xs font-bold uppercase tracking-wider">Status</span>
                     </div>
                     <div className="text-2xl font-black italic capitalize">{data.status}</div>
                  </CardContent>
               </Card>
               <Card className="bg-gradient-to-br from-amber-500/5 to-orange-500/5 border-amber-500/20 shadow-sm transition-all hover:shadow-md hover:border-amber-500/40">
                  <CardContent className="pt-4 pb-4">
                     <div className="flex items-center gap-2 mb-1 text-amber-500">
                       <Trophy className="size-4" />
                       <span className="text-xs font-bold uppercase tracking-wider">Critical</span>
                     </div>
                     <div className="text-2xl font-black italic">
                       {data.feedback_items.filter(i => i.severity === "critical").length}
                       <span className="text-sm font-normal text-muted-foreground ml-1">issues</span>
                     </div>
                  </CardContent>
               </Card>
            </div>
          </div>
        </section>

        {/* Right Panel: Feedback Timeline */}
        <aside className="lg:col-span-5 xl:col-span-4 h-[calc(100vh-140px)] sticky top-28">
           <FeedbackTimeline 
            items={data.feedback_items} 
            currentTime={currentTime}
            onItemClick={handleFeedbackClick}
          />
        </aside>
      </main>
    </div>
  )
}
