"use client"

import { cn } from "@/lib/utils"

interface Emotion {
  name: string
  value: number
  color: string
}

interface EmotionIndicatorProps {
  emotions: Emotion[]
  className?: string
}

export function EmotionIndicator({ emotions, className }: EmotionIndicatorProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {emotions.map((emotion) => (
        <div key={emotion.name} className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{emotion.name}</span>
            <span className="font-medium">{Math.round(emotion.value)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${emotion.value}%`,
                backgroundColor: emotion.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

interface PacingIndicatorProps {
  wordsPerMinute: number
  target: { min: number; max: number }
  className?: string
}

export function PacingIndicator({ wordsPerMinute, target, className }: PacingIndicatorProps) {
  const isGood = wordsPerMinute >= target.min && wordsPerMinute <= target.max
  const isSlow = wordsPerMinute < target.min
  const isFast = wordsPerMinute > target.max

  const position = Math.min(100, Math.max(0, ((wordsPerMinute - 80) / (200 - 80)) * 100))
  const targetStart = ((target.min - 80) / (200 - 80)) * 100
  const targetWidth = ((target.max - target.min) / (200 - 80)) * 100

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Speaking Pace</span>
        <span className={cn(
          "font-medium",
          isGood && "text-[oklch(0.7_0.18_160)]",
          isSlow && "text-[oklch(0.75_0.15_200)]",
          isFast && "text-[oklch(0.75_0.15_45)]"
        )}>
          {wordsPerMinute} WPM
        </span>
      </div>
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-secondary">
        {/* Target zone */}
        <div
          className="absolute h-full bg-[oklch(0.7_0.18_160/0.2)]"
          style={{
            left: `${targetStart}%`,
            width: `${targetWidth}%`,
          }}
        />
        {/* Current position indicator */}
        <div
          className={cn(
            "absolute top-0 h-full w-1 rounded-full transition-all duration-300",
            isGood && "bg-[oklch(0.7_0.18_160)]",
            isSlow && "bg-[oklch(0.75_0.15_200)]",
            isFast && "bg-[oklch(0.75_0.15_45)]"
          )}
          style={{ left: `${position}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>80</span>
        <span className="text-[oklch(0.7_0.18_160)]">
          Target: {target.min}-{target.max}
        </span>
        <span>200</span>
      </div>
    </div>
  )
}
