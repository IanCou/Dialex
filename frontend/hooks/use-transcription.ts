"use client"

import { useCallback, useRef, useState } from "react"

const BACKEND_WS_URL =
  process.env.NEXT_PUBLIC_BACKEND_WS_URL ?? "ws://localhost:8000"

interface UseTranscriptionOptions {
  /** Called each time a final transcript segment arrives. */
  onFinalTranscript?: (text: string) => void
  /** Called when the connection or mic access errors out. */
  onError?: (message: string) => void
}

export function useTranscription(options: UseTranscriptionOptions = {}) {
  const [isRecording, setIsRecording] = useState(false)
  const [interimText, setInterimText] = useState("")
  const [error, setError] = useState<string | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  // Store options in a ref so the callbacks always see the latest values
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Resolvers for waitForComplete()
  const completeResolversRef = useRef<Array<() => void>>([])

  const resolveAllComplete = useCallback(() => {
    for (const resolve of completeResolversRef.current) {
      resolve()
    }
    completeResolversRef.current = []
  }, [])

  /**
   * Returns a promise that resolves when the current recording session
   * has fully completed (final transcript received and WS closed).
   * If not recording, resolves immediately.
   * Has a safety timeout of 5 seconds.
   */
  const waitForComplete = useCallback((): Promise<void> => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      completeResolversRef.current.push(resolve)
      // Safety timeout — don't wait forever
      setTimeout(() => {
        const idx = completeResolversRef.current.indexOf(resolve)
        if (idx !== -1) {
          completeResolversRef.current.splice(idx, 1)
          resolve()
        }
      }, 5000)
    })
  }, [])

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop()
    }
    mediaRecorderRef.current = null

    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      // Tell the backend we are done so it can do a final transcription
      wsRef.current.send(JSON.stringify({ type: "stop" }))
      // Don't close immediately — wait for the final transcript to come back
      // The server will close after sending the final response
    }

    setIsRecording(false)
  }, [])

  const startRecording = useCallback(async () => {
    if (isRecording) return
    setError(null)
    setInterimText("")

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
    } catch {
      const msg = "Microphone access denied. Please allow microphone access."
      setError(msg)
      optionsRef.current.onError?.(msg)
      return
    }
    streamRef.current = stream

    const ws = new WebSocket(`${BACKEND_WS_URL}/api/transcribe/ws`)
    wsRef.current = ws

    ws.onopen = () => {
      // Prefer opus/webm; fall back to whatever the browser supports
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : ""

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(e.data)
        }
      }

      // Send chunks every 250 ms for low-latency feel
      recorder.start(250)
      setIsRecording(true)
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string)

        if (data.type === "transcript") {
          if (data.is_final) {
            setInterimText("")
            optionsRef.current.onFinalTranscript?.(data.text.trim())
            // Close websocket after receiving final transcript
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.close()
            }
            wsRef.current = null
            // Signal that the recording is fully done
            resolveAllComplete()
          } else {
            setInterimText(data.text)
          }
        } else if (data.type === "error") {
          const msg = data.message ?? "Transcription error"
          setError(msg)
          optionsRef.current.onError?.(msg)
          stopRecording()
          resolveAllComplete()
        }
      } catch {
        // Ignore malformed messages
      }
    }

    ws.onerror = () => {
      const msg = "WebSocket connection failed. Is the backend running?"
      setError(msg)
      optionsRef.current.onError?.(msg)
      stopRecording()
      resolveAllComplete()
    }

    ws.onclose = () => {
      setIsRecording(false)
      resolveAllComplete()
    }
  }, [isRecording, stopRecording, resolveAllComplete])

  return {
    isRecording,
    interimText,
    error,
    startRecording,
    stopRecording,
    waitForComplete,
  }
}
