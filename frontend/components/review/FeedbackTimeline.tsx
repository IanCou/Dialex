"use client"

import { FeedbackItem } from "@/hooks/use-analytics"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { AlertCircle, Lightbulb, MessageSquare, ShieldAlert } from "lucide-react"
import { cn } from "@/lib/utils"

interface FeedbackTimelineProps {
  items: FeedbackItem[]
  currentTime: number // in seconds
  onItemClick: (item: FeedbackItem) => void
}

const CATEGORY_ICONS = {
  argument_quality: <Lightbulb className="size-4" />,
  body_language: <MessageSquare className="size-4" />,
  logical_fallacy: <ShieldAlert className="size-4" />,
  missed_rebuttal: <AlertCircle className="size-4" />
}

const SEVERITY_COLORS = {
  info: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  warning: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  critical: "bg-destructive/10 text-destructive border-destructive/20"
}

export function FeedbackTimeline({ items, currentTime, onItemClick }: FeedbackTimelineProps) {
  const sortedItems = [...items].sort((a, b) => a.timestamp_ms - b.timestamp_ms)

  // Find the most recent active item
  const activeIndex = sortedItems.findIndex((item, idx) => {
    const nextItem = sortedItems[idx + 1]
    const currentMs = currentTime * 1000
    return currentMs >= item.timestamp_ms && (!nextItem || currentMs < nextItem.timestamp_ms)
  })

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000)
    const m = Math.floor(s / 60)
    return `${m}:${(s % 60).toString().padStart(2, "0")}`
  }

  return (
    <div className="flex flex-col h-full max-h-[600px] lg:max-h-full overflow-hidden bg-muted/30 rounded-xl border border-border shadow-inner">
      <div className="p-4 border-b border-border flex items-center justify-between bg-card/50 shrink-0">
        <h3 className="font-semibold text-lg">AI Feedback Timeline</h3>
        <Badge variant="outline" className="rounded-full bg-background/50">
          {items.length} Insights
        </Badge>
      </div>

      <ScrollArea className="flex-1 min-h-0 p-4 shadow-inner">
        <div className="space-y-4">
          {sortedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-3">
              <MessageSquare className="size-12 opacity-20" />
              <p className="text-sm">No significant feedback detected yet.</p>
            </div>
          ) : (
            sortedItems.map((item, idx) => {
              const isActive = activeIndex === idx
              
              return (
                <div 
                  key={idx}
                  className={cn(
                    "relative pl-8 pb-6 border-l transition-all duration-300 group cursor-pointer",
                    isActive ? "border-accent scale-[1.02]" : "border-muted-foreground/20 hover:border-accent/40"
                  )}
                  onClick={() => onItemClick(item)}
                >
                  {/* Point Marker */}
                  <div className={cn(
                    "absolute left-0 top-1 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-background transition-colors shadow-sm",
                    isActive ? "bg-accent scale-125" : "bg-muted-foreground/30 group-hover:bg-accent/40"
                  )} />

                  <div className={cn(
                    "p-4 rounded-lg border transition-all duration-300 shadow-sm hover:shadow-md",
                    isActive ? "bg-card border-accent ring-1 ring-accent/20" : "bg-card/50 border-transparent hover:border-muted-foreground/20"
                  )}>
                    <div className="flex items-center justify-between mb-2">
                       <span className="text-xs font-mono font-bold text-accent/80">
                         {formatTime(item.timestamp_ms)}
                       </span>
                       <Badge variant="outline" className={cn("text-[10px] uppercase font-bold px-2 py-0 border-transparent", SEVERITY_COLORS[item.severity])}>
                         {item.severity}
                       </Badge>
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      <div className="p-1.5 rounded-md bg-muted text-foreground/70">
                        {CATEGORY_ICONS[item.category]}
                      </div>
                      <h4 className="text-sm font-bold capitalize leading-none">
                        {item.category.replace("_", " ")}
                      </h4>
                    </div>

                    <p className="text-sm leading-relaxed mb-3 font-medium">
                      {item.note}
                    </p>

                    <blockquote className="text-[11px] text-muted-foreground italic border-l-2 border-muted pl-3 py-1 bg-muted/20 rounded-r">
                      &quot;{item.transcript_ref}&quot;
                    </blockquote>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
