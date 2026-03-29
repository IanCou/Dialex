"use client"

import { useCallback, useRef, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

interface Emotion {
  name: string
  value: number
  color: string
}

interface UseHumeOptions {
  /** Function that returns current transcript text for WPM calculation */
  getTranscriptText?: () => string
}

interface UseHumeReturn {
  wpm: number
  emotions: Emotion[]
  isAnalyzing: boolean
  error: string | null
  startCapture: (stream: MediaStream) => void
  stopCapture: () => void
}

const DEFAULT_EMOTIONS: Emotion[] = [
  { name: "Confidence", value: 0, color: "oklch(0.7 0.18 160)" },
  { name: "Conviction", value: 0, color: "oklch(0.65 0.2 280)" },
  { name: "Calmness", value: 0, color: "oklch(0.7 0.2 200)" },
  { name: "Engagement", value: 0, color: "oklch(0.75 0.15 45)" },
]

export function useHume(options: UseHumeOptions = {}): UseHumeReturn {
  const [wpm, setWpm] = useState(0)
  const [emotions, setEmotions] = useState<Emotion[]>(DEFAULT_EMOTIONS)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const prevWordCountRef = useRef<number>(0)
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Interval duration in seconds (how often we sample)
  const ANALYSIS_INTERVAL_SEC = 5

  /**
   * Record a fresh 4-second clip from the stream, then send it.
   * Each clip is a standalone valid webm file (has its own header).
   *
   * WPM is calculated using a sliding window: we track how many NEW words
   * were added to the transcript since the last analysis tick, then compute
   * WPM = (deltaWords / intervalSeconds) * 60. This gives real-time speaking
   * pace instead of a diluted total-words / total-time average.
   */
  const recordAndAnalyze = useCallback(
    (stream: MediaStream) => {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm"

      const recorder = new MediaRecorder(stream, { mimeType })
      const chunks: Blob[] = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }

      recorder.onstop = async () => {
        if (chunks.length === 0) return

        const blob = new Blob(chunks, { type: mimeType })
        if (blob.size < 1000) return

        // Calculate delta words since last tick for accurate WPM
        const transcriptText = optionsRef.current.getTranscriptText?.() ?? ""
        const currentWordCount = transcriptText.trim().split(/\s+/).filter(Boolean).length
        const deltaWords = currentWordCount - prevWordCountRef.current
        prevWordCountRef.current = currentWordCount

        // If no new words were spoken, skip WPM update (keep previous value)
        // but still send audio for emotion analysis
        const sendWordCount = deltaWords > 0 ? deltaWords : 0
        const sendDuration = ANALYSIS_INTERVAL_SEC

        setIsAnalyzing(true)
        setError(null)

        try {
          const formData = new FormData()
          formData.append("audio", blob, "audio.webm")
          formData.append("word_count", String(sendWordCount))
          formData.append("duration_seconds", String(sendDuration))

          const resp = await fetch(`${BACKEND_URL}/api/hume/analyze`, {
            method: "POST",
            body: formData,
          })

          if (!resp.ok) {
            const detail = await resp.text()
            throw new Error(`Hume analysis failed: ${detail}`)
          }

          const data = await resp.json()
          // Only update WPM if there were new words (keeps last value during silence)
          if (data.wpm > 0) setWpm(Math.round(data.wpm))
          if (data.emotions?.length > 0) setEmotions(data.emotions)
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Hume analysis failed"
          setError(msg)
        } finally {
          setIsAnalyzing(false)
        }
      }

      // Record for 4 seconds then stop (gives 1s gap before next cycle)
      recorder.start()
      setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop()
        }
      }, 4000)
    },
    [],
  )

  const startCapture = useCallback(
    (stream: MediaStream) => {
      streamRef.current = stream
      prevWordCountRef.current = 0

      // Record and analyze every 5 seconds
      // First analysis after 5 seconds
      intervalRef.current = setInterval(() => {
        if (streamRef.current && streamRef.current.active) {
          recordAndAnalyze(streamRef.current)
        }
      }, 5000)
    },
    [recordAndAnalyze],
  )

  const stopCapture = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    // Do one final recording
    if (streamRef.current && streamRef.current.active) {
      recordAndAnalyze(streamRef.current)
    }
    streamRef.current = null
  }, [recordAndAnalyze])

  return {
    wpm,
    emotions,
    isAnalyzing,
    error,
    startCapture,
    stopCapture,
  }
}
