"use client"

import { useCallback, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

export interface ArgumentNote {
  claim: string
  supporting_evidence: string[]
  strength: "strong" | "moderate" | "weak"
}

export interface NoteFeedback {
  category:
    | "structure"
    | "evidence"
    | "logic"
    | "counter_arguments"
    | "strategy"
  rating: "strong" | "needs_work" | "missing"
  message: string
}

export interface NoteAnalysis {
  transcription: string
  arguments: ArgumentNote[]
  feedback: NoteFeedback[]
  overall_preparedness:
    | "well_prepared"
    | "partially_prepared"
    | "needs_more_prep"
  summary: string
  suggested_improvements: string[]
}

export function useNotes() {
  const [analysis, setAnalysis] = useState<NoteAnalysis | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const analyzeNotes = useCallback(
    async (file: File, topic?: string, side?: string) => {
      setIsAnalyzing(true)
      setError(null)
      setUploadedFile(file)

      const url = URL.createObjectURL(file)
      setPreviewUrl(url)

      const formData = new FormData()
      formData.append("image", file)
      if (topic) formData.append("topic", topic)
      if (side) formData.append("side", side)

      try {
        const res = await fetch(`${BACKEND_URL}/api/notes/analyze`, {
          method: "POST",
          body: formData,
        })

        if (!res.ok) {
          const detail = await res
            .json()
            .catch(() => ({ detail: "Analysis failed" }))
          setError(detail.detail || "Failed to analyze notes")
          return
        }

        const data: NoteAnalysis = await res.json()
        setAnalysis(data)
      } catch {
        setError("Could not reach backend. Is the server running?")
      } finally {
        setIsAnalyzing(false)
      }
    },
    [],
  )

  const clearNotes = useCallback(() => {
    setAnalysis(null)
    setUploadedFile(null)
    setError(null)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
  }, [previewUrl])

  return {
    analysis,
    isAnalyzing,
    error,
    uploadedFile,
    previewUrl,
    analyzeNotes,
    clearNotes,
  }
}
