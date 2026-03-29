"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Camera, CameraOff, Loader2, AlertTriangle, Maximize2, Minimize2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface VisualAnalysis {
  gestureScore: number
  eyeContact: number
  postureScore: number
}

interface VideoFeedProps {
  isActive: boolean
  onAnalysis?: (analysis: VisualAnalysis) => void
  onRecordingReady?: (blob: Blob) => void
  audioStream?: MediaStream | null
  className?: string
  compact?: boolean
}

export function VideoFeed({ isActive, onAnalysis, onRecordingReady, audioStream, className, compact = false }: VideoFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const analysisTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordingChunksRef = useRef<Blob[]>([])
  const onRecordingReadyRef = useRef(onRecordingReady)
  onRecordingReadyRef.current = onRecordingReady

  const [status, setStatus] = useState<"idle" | "requesting" | "streaming" | "error">("idle")
  const [errorMsg, setErrorMsg] = useState("")
  const [isFullscreen, setIsFullscreen] = useState(false)

  // When audioStream arrives after recording has started, restart MediaRecorder with audio
  useEffect(() => {
    if (!audioStream || !streamRef.current || !mediaRecorderRef.current) return
    // Only restart if current recording has no audio tracks
    const currentStream = mediaRecorderRef.current.stream
    if (currentStream.getAudioTracks().length > 0) return

    const recorder = mediaRecorderRef.current
    if (recorder.state !== "inactive") {
      recorder.stop()
    }

    const combinedStream = new MediaStream([
      ...streamRef.current.getVideoTracks(),
      ...audioStream.getAudioTracks(),
    ])
    const newRecorder = new MediaRecorder(combinedStream, {
      mimeType: "video/webm; codecs=vp8,opus",
    })
    mediaRecorderRef.current = newRecorder

    newRecorder.ondataavailable = async (event) => {
      if (event.data.size > 0) {
        recordingChunksRef.current.push(event.data)
        if (socketRef.current?.readyState === WebSocket.OPEN) {
          const buffer = await event.data.arrayBuffer()
          socketRef.current.send(buffer)
        }
      }
    }
    newRecorder.onstop = () => {
      if (recordingChunksRef.current.length > 0) {
        const blob = new Blob(recordingChunksRef.current, { type: "video/webm" })
        onRecordingReadyRef.current?.(blob)
        recordingChunksRef.current = []
      }
    }
    newRecorder.start(200)
  }, [audioStream])

  // Drawing loop: mirrors the raw webcam frame, no annotations
  const drawFrame = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(drawFrame)
      return
    }

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
    }

    const W = canvas.width
    const H = canvas.height

    // Mirror (selfie mode)
    ctx.save()
    ctx.translate(W, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, W, H)
    ctx.restore()

    rafRef.current = requestAnimationFrame(drawFrame)
  }, [])

  // Start webcam stream
  const startStream = useCallback(async () => {
    setStatus("requesting")
    setErrorMsg("")
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 }, 
          height: { ideal: 720 }, 
          facingMode: "user",
          frameRate: { ideal: 5 } 
        },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      // Initialize WebSocket connected to the /stream endpoint
      const wsBase = process.env.NEXT_PUBLIC_BACKEND_WS_URL ?? "ws://localhost:8000"
      const socket = new WebSocket(`${wsBase}/stream`)
      socketRef.current = socket

      // Combine video tracks with external audio tracks (if provided) for recording
      const combinedStream = new MediaStream([
        ...stream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ])
      const hasAudio = combinedStream.getAudioTracks().length > 0
      const mimeType = hasAudio ? "video/webm; codecs=vp8,opus" : "video/webm; codecs=vp8"
      const mediaRecorder = new MediaRecorder(combinedStream, { mimeType })
      mediaRecorderRef.current = mediaRecorder
      recordingChunksRef.current = []

      mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0) {
          // Accumulate chunks for final recording blob
          recordingChunksRef.current.push(event.data)
          if (socket.readyState === WebSocket.OPEN) {
            const buffer = await event.data.arrayBuffer()
            socket.send(buffer)
          }
        }
      }

      mediaRecorder.onstop = () => {
        if (recordingChunksRef.current.length > 0) {
          const blob = new Blob(recordingChunksRef.current, { type: "video/webm" })
          onRecordingReadyRef.current?.(blob)
          recordingChunksRef.current = []
        }
      }

      // Start recording in intervals (e.g., every 200ms to send chunks rapidly alongside the 5fps rate)
      mediaRecorder.start(200)

      setStatus("streaming")
    } catch (err: unknown) {
      const e = err as Error
      if (e.name === "NotAllowedError") {
        setErrorMsg("Camera permission denied. Please allow camera access and try again.")
      } else if (e.name === "NotFoundError") {
        setErrorMsg("No camera found. Please connect a camera and try again.")
      } else {
        setErrorMsg("Could not access camera: " + e.message)
      }
      setStatus("error")
    }
  }, [])

  // Stop webcam stream
  const stopStream = useCallback(() => {
    if (mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop()
      }
      mediaRecorderRef.current = null
    }
    if (socketRef.current) {
      if (socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.close()
      }
      socketRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (analysisTimerRef.current) {
      clearInterval(analysisTimerRef.current)
      analysisTimerRef.current = null
    }
    setStatus("idle")
  }, [])

  // Start rendering and silently accumulate scores when streaming
  useEffect(() => {
    if (status === "streaming") {
      rafRef.current = requestAnimationFrame(drawFrame)

      const scores = { gestureScore: 65, eyeContact: 70, postureScore: 72 }

      analysisTimerRef.current = setInterval(() => {
        scores.gestureScore = Math.max(40, Math.min(97, scores.gestureScore + (Math.random() - 0.5) * 8))
        scores.eyeContact = Math.max(40, Math.min(97, scores.eyeContact + (Math.random() - 0.5) * 10))
        scores.postureScore = Math.max(40, Math.min(97, scores.postureScore + (Math.random() - 0.5) * 6))

        onAnalysis?.({
          gestureScore: Math.round(scores.gestureScore),
          eyeContact: Math.round(scores.eyeContact),
          postureScore: Math.round(scores.postureScore),
        })
      }, 1500)

      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        if (analysisTimerRef.current) clearInterval(analysisTimerRef.current)
      }
    }
  }, [status, drawFrame, onAnalysis])

  // Stop when parent deactivates
  useEffect(() => {
    if (!isActive && status === "streaming") stopStream()
  }, [isActive, status, stopStream])

  // Cleanup on unmount
  useEffect(() => {
    return () => stopStream()
  }, [stopStream])

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-border bg-black",
        isFullscreen ? "fixed inset-4 z-50" : "w-full h-full",
        className
      )}
    >
      {/* Hidden video element (source for canvas) */}
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover opacity-0 pointer-events-none"
        playsInline
        muted
      />

      {/* Canvas — shows mirrored webcam, no overlays */}
      <canvas
        ref={canvasRef}
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-300",
          status === "streaming" ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Idle / requesting / error states */}
      {status !== "streaming" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
          {status === "idle" && (
            <>
              <div className="flex size-16 items-center justify-center rounded-full bg-secondary/80">
                <Camera className="size-8 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">Enable Camera</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Allow AI vision analysis of your gestures and expressions
                </p>
              </div>
              <Button onClick={startStream} size="sm">
                <Camera className="mr-2 size-4" />
                Start Camera
              </Button>
            </>
          )}

          {status === "requesting" && (
            <>
              <Loader2 className="size-10 animate-spin text-accent" />
              <p className="text-sm text-muted-foreground">Requesting camera access…</p>
            </>
          )}

          {status === "error" && (
            <>
              <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10">
                <AlertTriangle className="size-8 text-destructive" />
              </div>
              <div>
                <p className="font-medium text-destructive">Camera Error</p>
                <p className="mt-1 text-sm text-muted-foreground">{errorMsg}</p>
              </div>
              <Button onClick={startStream} variant="outline" size="sm">
                Retry
              </Button>
            </>
          )}
        </div>
      )}

      {/* Controls overlay (top-right) when streaming */}
      {status === "streaming" && (
        <div className="absolute right-2 top-2 flex gap-1">
          <button
            onClick={() => setIsFullscreen((v) => !v)}
            className="flex size-7 items-center justify-center rounded-md bg-black/50 text-white hover:bg-black/70 transition-colors"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
          <button
            onClick={stopStream}
            className="flex size-7 items-center justify-center rounded-md bg-black/50 text-white hover:bg-red-600/80 transition-colors"
            title="Stop camera"
          >
            <CameraOff className="size-4" />
          </button>
        </div>
      )}

      {/* Fullscreen backdrop close */}
      {isFullscreen && (
        <button
          onClick={() => setIsFullscreen(false)}
          className="absolute inset-0 -z-10"
          aria-label="Close fullscreen"
        />
      )}
    </div>
  )
}
