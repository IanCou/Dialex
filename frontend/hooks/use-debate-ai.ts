"use client"

import { useCallback, useRef, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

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

export interface InterventionAlert {
  alert_type: "poo" | "poi"
  reason: string
  suggestion: string
}

interface UseDebateAIOptions {
  topic: string
  userSide: string
}

export function useDebateAI({ topic, userSide }: UseDebateAIOptions) {
  const [tips, setTips] = useState<Tip[]>([])
  const [lastFeedback, setLastFeedback] = useState<Feedback | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [intervention, setIntervention] = useState<InterventionAlert | null>(null)
  const [researchNotes, setResearchNotes] = useState<string | null>(null)
  const [researchSources, setResearchSources] = useState<{ title: string; url: string }[]>([])

  const interventionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const transcriptRef = useRef<TranscriptEntry[]>([])
  const topicRef = useRef(topic)
  const sideRef = useRef(userSide)
  topicRef.current = topic
  sideRef.current = userSide

  const analyze = useCallback(async (transcript: TranscriptEntry[]) => {
    transcriptRef.current = transcript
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

  const updateTranscript = useCallback((transcript: TranscriptEntry[]) => {
    transcriptRef.current = transcript
  }, [])

  const checkIntervention = useCallback(async () => {
    const transcript = transcriptRef.current
    if (transcript.length < 2) return

    try {
      const res = await fetch(`${BACKEND_URL}/api/debate/intervention`, {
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
      if (data.alert) {
        setIntervention({
          alert_type: data.alert_type,
          reason: data.reason,
          suggestion: data.suggestion,
        })
        // Auto-dismiss after 10 seconds
        setTimeout(() => setIntervention(null), 10000)
      }
    } catch {
      // Silently fail
    }
  }, [])

  const startMonitoring = useCallback(() => {
    if (interventionTimerRef.current) return
    interventionTimerRef.current = setInterval(checkIntervention, 10000)
  }, [checkIntervention])

  const stopMonitoring = useCallback(() => {
    if (interventionTimerRef.current) {
      clearInterval(interventionTimerRef.current)
      interventionTimerRef.current = null
    }
  }, [])

  const dismissIntervention = useCallback(() => {
    setIntervention(null)
  }, [])

  const research = useCallback(async (researchTopic: string, researchSide: string) => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/debate/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: researchTopic,
          user_side: researchSide,
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (data.research_notes) setResearchNotes(data.research_notes)
      if (data.sources) setResearchSources(data.sources)
    } catch {
      // Silently fail — research is non-critical, AI will debate without it
    }
  }, [])

  return {
    tips,
    lastFeedback,
    isAnalyzing,
    intervention,
    researchNotes,
    researchSources,
    analyze,
    updateTranscript,
    startMonitoring,
    stopMonitoring,
    dismissIntervention,
    research,
  }
}
