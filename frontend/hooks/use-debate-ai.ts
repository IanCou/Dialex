"use client"

import { useCallback, useRef, useState } from "react"

import { getBackendUrl } from "@/lib/config"

const BACKEND_URL = getBackendUrl()

interface TranscriptEntry {
  speaker: string
  text: string
  timestamp: number
}

interface Tip {
  type: "good" | "suggestion" | "warning"
  message: string
}

interface Feedback {
  type: "good" | "suggestion" | "warning"
  message: string
}

interface UseDebateAIOptions {
  topic: string
  userSide: string
}

export function useDebateAI({ topic, userSide }: UseDebateAIOptions) {
  const [tips, setTips] = useState<Tip[]>([])
  const [lastFeedback, setLastFeedback] = useState<Feedback | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  const topicRef = useRef(topic)
  const sideRef = useRef(userSide)
  topicRef.current = topic
  sideRef.current = userSide

  const analyze = useCallback(async (transcript: TranscriptEntry[]) => {
    if (transcript.length < 2) return

    setIsAnalyzing(true)
    try {
      const res = await fetch(`${BACKEND_URL}/api/debate/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          topic: topicRef.current,
          user_side: sideRef.current,
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (data.tips?.length) setTips(data.tips)
      if (data.feedback) setLastFeedback(data.feedback)
    } catch {
      // Silently fail — tips are non-critical
    } finally {
      setIsAnalyzing(false)
    }
  }, [])

  return {
    tips,
    lastFeedback,
    isAnalyzing,
    analyze,
  }
}
