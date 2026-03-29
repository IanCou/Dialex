"use client"

import { useCallback, useEffect, useRef, useState } from "react"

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
  const ownsStreamRef = useRef(false)
  // Use a ref for the recording guard so startRecording's dependency array
  // does not include the isRecording state (which would recreate the callback
  // on every state flip and risk stale closures).
  const isRecordingRef = useRef(false)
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

  /** Tear down a specific WebSocket, detaching all listeners first. */
  const destroyWs = useCallback((ws: WebSocket) => {
    ws.onopen = null
    ws.onmessage = null
    ws.onerror = null
    ws.onclose = null
    if (
      ws.readyState === WebSocket.OPEN ||
      ws.readyState === WebSocket.CONNECTING
    ) {
      ws.close()
    }
  }, [])

  // Cleanup on unmount — prevents the React 18 Strict Mode double-mount
  // from leaving orphaned WebSockets that the backend tries to read from.
  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop()
      }
      mediaRecorderRef.current = null

      if (ownsStreamRef.current) {
        streamRef.current?.getTracks().forEach((t) => t.stop())
      }
      streamRef.current = null

      if (wsRef.current) {
        destroyWs(wsRef.current)
        wsRef.current = null
      }

      isRecordingRef.current = false
      resolveAllComplete()
    }
  }, [destroyWs, resolveAllComplete])

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return
    isRecordingRef.current = false

    const recorder = mediaRecorderRef.current
    const ws = wsRef.current

    if (recorder && recorder.state !== "inactive") {
      // Send the {type:"stop"} message AFTER the final ondataavailable chunk
      // has been dispatched, so the backend receives all audio before the
      // "stop" signal.  MediaRecorder fires dataavailable then onstop.
      recorder.onstop = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "stop" }))
        }
      }
      recorder.stop()
    } else {
      // No active recorder — send stop directly
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "stop" }))
      }
    }
    mediaRecorderRef.current = null

    if (ownsStreamRef.current) {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
    streamRef.current = null
    ownsStreamRef.current = false

    setIsRecording(false)
  }, [])

  const startRecording = useCallback(
    async (existingStream?: MediaStream) => {
      if (isRecordingRef.current) return
      setError(null)
      setInterimText("")

      // Dispose of any leftover WebSocket from a previous session so we
      // never have two connections sharing the same wsRef.
      if (wsRef.current) {
        destroyWs(wsRef.current)
        wsRef.current = null
      }

      let stream: MediaStream
      if (existingStream) {
        stream = existingStream
        ownsStreamRef.current = false
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          })
        } catch {
          const msg =
            "Microphone access denied. Please allow microphone access."
          setError(msg)
          optionsRef.current.onError?.(msg)
          return
        }
        ownsStreamRef.current = true
      }
      streamRef.current = stream

      const ws = new WebSocket(`${BACKEND_WS_URL}/api/transcribe/ws`)
      wsRef.current = ws

      ws.onopen = () => {
        // Guard: if this WS was superseded before it finished opening, kill it
        if (wsRef.current !== ws) {
          ws.close()
          return
        }

        // Prefer opus/webm; fall back through common types for cross-browser support
        const candidates = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/ogg;codecs=opus",
          "audio/mp4",
        ]
        const mimeType = candidates.find((t) =>
          MediaRecorder.isTypeSupported(t),
        )

        let recorder: MediaRecorder
        try {
          recorder = new MediaRecorder(
            stream,
            mimeType ? { mimeType } : undefined,
          )
        } catch {
          const msg =
            "Your browser does not support audio recording. Please try Chrome or Firefox."
          setError(msg)
          optionsRef.current.onError?.(msg)
          if (ownsStreamRef.current) {
            stream.getTracks().forEach((t) => t.stop())
          }
          ws.close()
          return
        }
        mediaRecorderRef.current = recorder

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
            ws.send(e.data)
          }
        }

        // Send chunks every 250 ms for low-latency feel
        try {
          recorder.start(250)
        } catch {
          const msg =
            "Failed to start audio recording. Please check browser permissions and try again."
          setError(msg)
          optionsRef.current.onError?.(msg)
          stopRecording()
          return
        }

        isRecordingRef.current = true
        setIsRecording(true)
      }

      ws.onmessage = (event) => {
        // Ignore messages from a stale (superseded) WebSocket
        if (wsRef.current !== ws) return

        try {
          const data = JSON.parse(event.data as string)

          if (data.type === "transcript") {
            if (data.is_final) {
              setInterimText("")
              optionsRef.current.onFinalTranscript?.(data.text.trim())
              // Close websocket after receiving final transcript
              ws.close()
              if (wsRef.current === ws) wsRef.current = null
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
        // Only act if this is still the active WebSocket
        if (wsRef.current !== ws) return
        const msg = "WebSocket connection failed. Is the backend running?"
        setError(msg)
        optionsRef.current.onError?.(msg)
        stopRecording()
        resolveAllComplete()
      }

      ws.onclose = () => {
        // Only act if this is still the active WebSocket
        if (wsRef.current !== ws) return
        isRecordingRef.current = false
        setIsRecording(false)
        resolveAllComplete()
      }
    },
    [stopRecording, destroyWs, resolveAllComplete],
  )

  return {
    isRecording,
    interimText,
    error,
    startRecording,
    stopRecording,
    waitForComplete,
  }
}
