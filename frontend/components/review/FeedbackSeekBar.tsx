"use client"

import { FeedbackItem } from "@/hooks/use-analytics"
import { Slider } from "@/components/ui/slider"
import { cn } from "@/lib/utils"

interface FeedbackSeekBarProps {
  currentTime: number
  duration: number
  feedbackItems: FeedbackItem[]
  onSeek: (time: number) => void
}

const CATEGORY_COLORS = {
  argument_quality: "bg-blue-500",
  body_language: "bg-purple-500",
  logical_fallacy: "bg-amber-500",
  missed_rebuttal: "bg-pink-500"
}

export function FeedbackSeekBar({ currentTime, duration, feedbackItems, onSeek }: FeedbackSeekBarProps) {
  const percentage = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="relative w-full h-8 flex items-center group">
      {/* Background Track */}
      <div className="absolute w-full h-1.5 bg-muted rounded-full overflow-hidden">
        <div 
          className="h-full bg-accent transition-all duration-100 ease-linear shadow-[0_0_8px_rgba(var(--accent-rgb),0.5)]" 
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Markers */}
      {duration > 0 && feedbackItems.map((item, idx) => {
        const markerPos = (item.timestamp_ms / 1000 / duration) * 100
        const colorClass = CATEGORY_COLORS[item.category] || "bg-foreground"
        
        return (
          <div 
            key={idx}
            className={cn(
              "absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-background cursor-pointer hover:scale-150 transition-transform shadow-sm",
              colorClass
            )}
            style={{ left: `${markerPos}%` }}
            onClick={(e) => {
              e.stopPropagation()
              onSeek(item.timestamp_ms / 1000)
            }}
            title={`${item.category}: ${item.note}`}
          />
        )
      })}

      {/* Invisible Slider for seeking */}
      <input 
        type="range"
        min={0}
        max={duration}
        value={currentTime}
        onChange={(e) => onSeek(parseFloat(e.target.value))}
        className="absolute w-full h-full opacity-0 cursor-pointer z-10"
      />
    </div>
  )
}
