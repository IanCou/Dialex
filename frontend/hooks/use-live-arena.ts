"use client"

import { useCallback, useEffect, useRef, useState } from "react"

const BACKEND_WS_URL =
  process.env.NEXT_PUBLIC_BACKEND_WS_URL ?? "ws://localhost:8000"

// ── Types ──────────────────────────────────────────────────────────────────

export interface Opponent {
  id: string
  name: string
  elo: number
}

export interface RoundInfo {
  round_index: number
  round_name: string
  round_key: "opening" | "rebuttal" | "closing"
  speaker_role: "player1" | "player2"
  duration_seconds: number
}

export type ArenaState =
  | "idle"
  | "queued"
  | "match_found"
  | "debating"
  | "finished"

export interface DebateResult {
  result: "win" | "loss" | "draw"
  yourScore: number
  opponentScore: number
  eloBefore: number
  eloAfter: number
  eloChange: number
  debateId: string
  mode: "ranked" | "casual"
}

export interface CriterionScore {
  score: number
  note: string
}

export interface Scorecard {
  criteria: {
    reasoning: CriterionScore
    evidence: CriterionScore
    rhetoric: CriterionScore
    relevance: CriterionScore
    engagement: CriterionScore
  }
  total: number
  summary: string
}

export interface PhaseJudgesNotes {
  phase: "opening" | "rebuttal" | "closing"
  yourScorecard: Scorecard
  opponentScorecard: Scorecard
}

export interface ScoreState {
  yourScore: number
  opponentScore: number
}

interface UseLiveArenaOptions {
  userId: string
  userEmail: string
  userName: string
  userElo: number
  mode: "ranked" | "casual"
  onOpponentTranscript?: (
    text: string,
    isFinal: boolean,
    timestamp: number,
  ) => void
  onError?: (message: string) => void
}

export function useLiveArena(options: UseLiveArenaOptions) {
  const [arenaState, setArenaState] = useState<ArenaState>("idle")
  const [opponent, setOpponent] = useState<Opponent | null>(null)
  const [topic, setTopic] = useState<string | null>(null)
  const [yourSide, setYourSide] = useState<"for" | "against" | null>(null)
  const [rounds, setRounds] = useState<RoundInfo[]>([])
  const [currentRound, setCurrentRound] = useState<RoundInfo | null>(null)
  const [isYourTurn, setIsYourTurn] = useState(false)
  const [roundTimeLeft, setRoundTimeLeft] = useState(0)
  const [scores, setScores] = useState<ScoreState>({
    yourScore: 0,
    opponentScore: 0,
  })
  const [judgesNotes, setJudgesNotes] = useState<PhaseJudgesNotes[]>([])
  const [debateResult, setDebateResult] = useState<DebateResult | null>(null)
  const [searchTime, setSearchTime] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const optionsRef = useRef(options)
  optionsRef.current = options
  const roundTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const searchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Message Handler ────────────────────────────────────────────────────

  const handleMessage = useCallback((msg: Record<string, unknown>) => {
    switch (msg.type) {
      case "queue_joined":
        setArenaState("queued")
        break

      case "match_found": {
        setArenaState("match_found")
        const opp = msg.opponent as { id: string; name: string; elo: number }
        setOpponent(opp)
        setTopic(msg.topic as string)
        setYourSide(msg.your_side as "for" | "against")
        if (searchTimerRef.current) {
          clearInterval(searchTimerRef.current)
          searchTimerRef.current = null
        }
        break
      }

      case "match_declined":
        setArenaState("idle")
        setOpponent(null)
        setTopic(null)
        setYourSide(null)
        break

      case "debate_start":
        setArenaState("debating")
        if (msg.rounds) {
          setRounds(msg.rounds as RoundInfo[])
        }
        break

      case "round_start": {
        const ri: RoundInfo = {
          round_index: msg.round_index as number,
          round_name: msg.round_name as string,
          round_key: msg.round_key as "opening" | "rebuttal" | "closing",
          speaker_role: msg.speaker_role as "player1" | "player2",
          duration_seconds: msg.duration_seconds as number,
        }
        setCurrentRound(ri)
        setIsYourTurn(msg.is_your_turn as boolean)
        setRoundTimeLeft(ri.duration_seconds)

        if (roundTimerRef.current) clearInterval(roundTimerRef.current)
        roundTimerRef.current = setInterval(() => {
          setRoundTimeLeft((prev) => {
            if (prev <= 1) {
              if (roundTimerRef.current) clearInterval(roundTimerRef.current)
              return 0
            }
            return prev - 1
          })
        }, 1000)
        break
      }

      case "round_end":
        setIsYourTurn(false)
        if (roundTimerRef.current) {
          clearInterval(roundTimerRef.current)
          roundTimerRef.current = null
        }
        setRoundTimeLeft(0)
        break

      case "opponent_transcript":
        optionsRef.current.onOpponentTranscript?.(
          msg.text as string,
          msg.is_final as boolean,
          msg.timestamp as number,
        )
        break

      case "score_update": {
        setScores({
          yourScore: msg.your_score as number,
          opponentScore: msg.opponent_score as number,
        })
        const notes = msg.judges_notes as
          | { your_scorecard: Scorecard; opponent_scorecard: Scorecard }
          | undefined
        if (notes) {
          setJudgesNotes((prev) => [
            ...prev,
            {
              phase: msg.phase as "opening" | "rebuttal" | "closing",
              yourScorecard: notes.your_scorecard,
              opponentScorecard: notes.opponent_scorecard,
            },
          ])
        }
        break
      }

      case "debate_end":
        setArenaState("finished")
        if (roundTimerRef.current) {
          clearInterval(roundTimerRef.current)
          roundTimerRef.current = null
        }
        setDebateResult({
          result: msg.result as "win" | "loss" | "draw",
          yourScore: msg.your_final_score as number,
          opponentScore: msg.opponent_final_score as number,
          eloBefore: msg.elo_before as number,
          eloAfter: msg.elo_after as number,
          eloChange: msg.elo_change as number,
          debateId: msg.debate_id as string,
          mode: msg.mode as "ranked" | "casual",
        })
        break

      case "opponent_disconnected":
        setArenaState("finished")
        if (roundTimerRef.current) {
          clearInterval(roundTimerRef.current)
          roundTimerRef.current = null
        }
        setDebateResult({
          result: "win",
          yourScore: 0,
          opponentScore: 0,
          eloBefore: optionsRef.current.userElo,
          eloAfter:
            optionsRef.current.userElo + ((msg.elo_change as number) ?? 0),
          eloChange: (msg.elo_change as number) ?? 0,
          debateId: "",
          mode: optionsRef.current.mode,
        })
        break

      case "error":
        setError(msg.message as string)
        optionsRef.current.onError?.(msg.message as string)
        break
    }
  }, [])

  // ── Connect WebSocket ──────────────────────────────────────────────────

  const connect = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return

    const ws = new WebSocket(`${BACKEND_WS_URL}/api/live/ws`)
    wsRef.current = ws

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string)
        handleMessage(msg)
      } catch {
        /* ignore */
      }
    }

    ws.onerror = () => {
      setError("WebSocket connection failed. Is the backend running?")
      optionsRef.current.onError?.(
        "WebSocket connection failed. Is the backend running?",
      )
    }

    ws.onclose = () => {
      wsRef.current = null
    }
  }, [handleMessage])

  // ── Actions ────────────────────────────────────────────────────────────

  const joinQueue = useCallback(() => {
    connect()

    const checkAndSend = () => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "join_queue",
            user_id: optionsRef.current.userId,
            user_email: optionsRef.current.userEmail,
            user_name: optionsRef.current.userName,
            user_elo: optionsRef.current.userElo,
            mode: optionsRef.current.mode,
          }),
        )
        setSearchTime(0)
        searchTimerRef.current = setInterval(() => {
          setSearchTime((prev) => prev + 1)
        }, 1000)
      } else {
        setTimeout(checkAndSend, 100)
      }
    }
    checkAndSend()
  }, [connect])

  const leaveQueue = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "leave_queue" }))
    }
    if (searchTimerRef.current) {
      clearInterval(searchTimerRef.current)
      searchTimerRef.current = null
    }
    setArenaState("idle")
    setSearchTime(0)
  }, [])

  const acceptMatch = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "accept_match" }))
    }
  }, [])

  const declineMatch = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "decline_match" }))
    }
    setArenaState("idle")
    setOpponent(null)
    setTopic(null)
    setYourSide(null)
  }, [])

  const sendTranscriptUpdate = useCallback(
    (text: string, isFinal: boolean, timestamp: number) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "transcript_update",
            text,
            is_final: isFinal,
            timestamp,
          }),
        )
      }
    },
    [],
  )

  const yieldTurn = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "yield_turn" }))
    }
  }, [])

  const forfeit = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "forfeit" }))
    }
    setArenaState("finished")
  }, [])

  const reset = useCallback(() => {
    setArenaState("idle")
    setOpponent(null)
    setTopic(null)
    setYourSide(null)
    setRounds([])
    setCurrentRound(null)
    setIsYourTurn(false)
    setRoundTimeLeft(0)
    setScores({ yourScore: 0, opponentScore: 0 })
    setJudgesNotes([])
    setDebateResult(null)
    setSearchTime(0)
    setError(null)
    if (roundTimerRef.current) {
      clearInterval(roundTimerRef.current)
      roundTimerRef.current = null
    }
    if (searchTimerRef.current) {
      clearInterval(searchTimerRef.current)
      searchTimerRef.current = null
    }
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close()
      if (roundTimerRef.current) clearInterval(roundTimerRef.current)
      if (searchTimerRef.current) clearInterval(searchTimerRef.current)
    }
  }, [])

  return {
    // State
    arenaState,
    opponent,
    topic,
    yourSide,
    rounds,
    currentRound,
    isYourTurn,
    roundTimeLeft,
    scores,
    judgesNotes,
    debateResult,
    searchTime,
    error,
    // Actions
    joinQueue,
    leaveQueue,
    acceptMatch,
    declineMatch,
    sendTranscriptUpdate,
    yieldTurn,
    forfeit,
    reset,
  }
}
