import { useState, useEffect } from "react"

export interface FeedbackItem {
  timestamp_ms: number
  category: "argument_quality" | "body_language" | "logical_fallacy" | "missed_rebuttal"
  severity: "info" | "warning" | "critical"
  note: string
  transcript_ref: string
}

export interface AnalyticsResponse {
  status: "pending" | "processing" | "complete" | "error"
  feedback_items: FeedbackItem[]
  video_url: string | null
}

export function useAnalytics(debateId: string) {
  const [data, setData] = useState<AnalyticsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let timeoutId: NodeJS.Timeout

    const poll = async () => {
      try {
        const { getBackendUrl } = await import("@/lib/config")
        const apiUrl = getBackendUrl()
        const res = await fetch(`${apiUrl}/api/debate/${debateId}/analytics`)
        if (!res.ok) throw new Error("Failed to fetch analytics")
        
        const json: AnalyticsResponse = await res.json()
        setData(json)

        if (json.status !== "complete" && json.status !== "error") {
          timeoutId = setTimeout(poll, 3000)
        }
      } catch (err) {
        console.error("Polling error:", err)
        setError("Error loading analytics results.")
      }
    }

    if (debateId) {
      poll()
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
    }
  }, [debateId])

  return { data, error }
}
