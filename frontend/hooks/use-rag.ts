"use client"

import { useCallback, useState } from "react"

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

interface EvidenceResult {
  text: string
  source: string | null
  relevance: number | null
}

export function useRAG() {
  const [results, setResults] = useState<EvidenceResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const search = useCallback(async (query: string, topic?: string) => {
    if (!query.trim()) return
    setIsSearching(true)
    setError(null)

    try {
      const res = await fetch(`${BACKEND_URL}/api/rag/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, topic, n_results: 5 }),
      })
      if (!res.ok) {
        setError("Failed to search evidence")
        return
      }
      const data = await res.json()
      setResults(data.results ?? [])
    } catch {
      setError("Could not reach backend")
    } finally {
      setIsSearching(false)
    }
  }, [])

  const seed = useCallback(async () => {
    try {
      await fetch(`${BACKEND_URL}/api/rag/seed`, { method: "POST" })
    } catch {
      // ignore
    }
  }, [])

  return { results, isSearching, error, search, seed }
}
