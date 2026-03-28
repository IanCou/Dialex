"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Camera, CameraOff, Loader2, AlertTriangle, Maximize2, Minimize2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface VisualAnalysis {
  gestureScore: number
  eyeContact: number
  postureScore: number
  expressionLabel: string
  expressionConfidence: number
}

interface DetectedFace {
  x: number
  y: number
  w: number
  h: number
  label: string
  confidence: number
}

interface VideoFeedProps {
  isActive: boolean
  onAnalysis?: (analysis: VisualAnalysis) => void
  className?: string
  compact?: boolean
}

// Simulated face-tracking that moves slightly each frame
function useFaceSimulator(streaming: boolean) {
  const faceRef = useRef<DetectedFace>({
    x: 0.28,
    y: 0.12,
    w: 0.44,
    h: 0.65,
    label: "Confident",
    confidence: 0.91,
  })
  const expressionLabels = ["Confident", "Engaged", "Focused", "Persuasive", "Calm"]
  const expressionIdx = useRef(0)
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const tick = useCallback(() => {
    const f = faceRef.current
    // Tiny drift to simulate natural movement
    f.x = Math.max(0.2, Math.min(0.35, f.x + (Math.random() - 0.5) * 0.008))
    f.y = Math.max(0.08, Math.min(0.18, f.y + (Math.random() - 0.5) * 0.005))
    f.w = Math.max(0.4, Math.min(0.55, f.w + (Math.random() - 0.5) * 0.006))
    f.confidence = Math.max(0.82, Math.min(0.99, f.confidence + (Math.random() - 0.5) * 0.02))
  }, [])

  useEffect(() => {
    if (!streaming) return
    // Occasionally change expression label
    const changeExpression = () => {
      expressionIdx.current = (expressionIdx.current + 1) % expressionLabels.length
      faceRef.current.label = expressionLabels[expressionIdx.current]
      transitionTimer.current = setTimeout(changeExpression, 5000 + Math.random() * 5000)
    }
    transitionTimer.current = setTimeout(changeExpression, 4000)
    return () => {
      if (transitionTimer.current) clearTimeout(transitionTimer.current)
    }
  }, [streaming])

  return { faceRef, tick }
}

export function VideoFeed({ isActive, onAnalysis, className, compact = false }: VideoFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const analysisTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const [status, setStatus] = useState<"idle" | "requesting" | "streaming" | "error">("idle")
  const [errorMsg, setErrorMsg] = useState("")
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [analysis, setAnalysis] = useState<VisualAnalysis>({
    gestureScore: 0,
    eyeContact: 0,
    postureScore: 0,
    expressionLabel: "—",
    expressionConfidence: 0,
  })

  const { faceRef, tick: tickFace } = useFaceSimulator(status === "streaming")

  // Drawing loop: copies video frame to canvas, then draws overlay
  const drawFrame = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(drawFrame)
      return
    }

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Match canvas size to video
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
    }

    const W = canvas.width
    const H = canvas.height

    // Mirror the video (selfie mode)
    ctx.save()
    ctx.translate(W, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, W, H)
    ctx.restore()

    // Advance simulated face position
    tickFace()
    const face = faceRef.current

    // --- Draw face bounding box (mirrored coords) ---
    const fx = (1 - face.x - face.w) * W
    const fy = face.y * H
    const fw = face.w * W
    const fh = face.h * H

    // Outer glow
    ctx.shadowColor = "rgba(139, 92, 246, 0.6)"
    ctx.shadowBlur = 14
    ctx.strokeStyle = "rgba(167, 139, 250, 0.9)"
    ctx.lineWidth = 2
    ctx.setLineDash([8, 4])
    ctx.beginPath()
    ctx.roundRect(fx, fy, fw, fh, 6)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.shadowBlur = 0

    // Corner accents
    const cornerLen = 18
    ctx.strokeStyle = "rgba(192, 132, 252, 1)"
    ctx.lineWidth = 3
    const corners: [number, number, number, number][] = [
      [fx, fy, 1, 1],
      [fx + fw, fy, -1, 1],
      [fx, fy + fh, 1, -1],
      [fx + fw, fy + fh, -1, -1],
    ]
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath()
      ctx.moveTo(cx + dx * cornerLen, cy)
      ctx.lineTo(cx, cy)
      ctx.lineTo(cx, cy + dy * cornerLen)
      ctx.stroke()
    })

    // Label pill above bounding box
    const labelText = `${face.label}  ${Math.round(face.confidence * 100)}%`
    const pillPadX = 10
    const pillPadY = 5
    const fontSize = Math.max(11, W * 0.022)
    ctx.font = `600 ${fontSize}px Inter, sans-serif`
    const textW = ctx.measureText(labelText).width
    const pillW = textW + pillPadX * 2
    const pillH = fontSize + pillPadY * 2
    const pillX = fx
    const pillY = fy - pillH - 6

    ctx.fillStyle = "rgba(109, 40, 217, 0.85)"
    ctx.beginPath()
    ctx.roundRect(pillX, pillY, pillW, pillH, 4)
    ctx.fill()

    ctx.fillStyle = "#f3e8ff"
    ctx.textBaseline = "middle"
    ctx.fillText(labelText, pillX + pillPadX, pillY + pillH / 2)

    // --- Scanning line animation ---
    const scanPos = ((Date.now() / 1000) % 1) * fh
    const grad = ctx.createLinearGradient(fx, fy + scanPos - 8, fx, fy + scanPos + 8)
    grad.addColorStop(0, "rgba(167, 139, 250, 0)")
    grad.addColorStop(0.5, "rgba(167, 139, 250, 0.5)")
    grad.addColorStop(1, "rgba(167, 139, 250, 0)")
    ctx.fillStyle = grad
    ctx.fillRect(fx, fy + scanPos - 8, fw, 16)

    // --- HUD: top-left status chip ---
    const chipText = "● LIVE AI ANALYSIS"
    const chipFontSize = Math.max(10, W * 0.018)
    ctx.font = `700 ${chipFontSize}px Inter, sans-serif`
    const chipW = ctx.measureText(chipText).width + 20
    ctx.fillStyle = "rgba(0,0,0,0.6)"
    ctx.beginPath()
    ctx.roundRect(8, 8, chipW, chipFontSize + 16, 4)
    ctx.fill()
    ctx.fillStyle = "#a78bfa"
    ctx.textBaseline = "middle"
    ctx.fillText(chipText, 18, 8 + (chipFontSize + 16) / 2)

    rafRef.current = requestAnimationFrame(drawFrame)
  }, [tickFace, faceRef])

  // Start / stop stream
  const startStream = useCallback(async () => {
    setStatus("requesting")
    setErrorMsg("")
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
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

  const stopStream = useCallback(() => {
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

  // Kick off drawing when streaming begins
  useEffect(() => {
    if (status === "streaming") {
      rafRef.current = requestAnimationFrame(drawFrame)

      // Emit analysis updates every 1.5 s
      const scores = {
        gestureScore: 65,
        eyeContact: 70,
        postureScore: 72,
        expressionLabel: "Confident",
        expressionConfidence: 0.91,
      }

      analysisTimerRef.current = setInterval(() => {
        scores.gestureScore = Math.max(40, Math.min(97, scores.gestureScore + (Math.random() - 0.5) * 8))
        scores.eyeContact = Math.max(40, Math.min(97, scores.eyeContact + (Math.random() - 0.5) * 10))
        scores.postureScore = Math.max(40, Math.min(97, scores.postureScore + (Math.random() - 0.5) * 6))
        scores.expressionLabel = faceRef.current.label
        scores.expressionConfidence = faceRef.current.confidence

        const next: VisualAnalysis = {
          gestureScore: Math.round(scores.gestureScore),
          eyeContact: Math.round(scores.eyeContact),
          postureScore: Math.round(scores.postureScore),
          expressionLabel: scores.expressionLabel,
          expressionConfidence: scores.expressionConfidence,
        }
        setAnalysis(next)
        onAnalysis?.(next)
      }, 1500)

      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current)
        if (analysisTimerRef.current) clearInterval(analysisTimerRef.current)
      }
    }
  }, [status, drawFrame, onAnalysis, faceRef])

  // Stop stream when parent deactivates
  useEffect(() => {
    if (!isActive && status === "streaming") {
      stopStream()
    }
  }, [isActive, status, stopStream])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopStream()
    }
  }, [stopStream])

  // Score colour helper
  const scoreColor = (v: number) => {
    if (v >= 75) return "text-[oklch(0.7_0.18_160)]"
    if (v >= 50) return "text-[oklch(0.75_0.15_45)]"
    return "text-destructive"
  }

  const scoreBarColor = (v: number) => {
    if (v >= 75) return "oklch(0.7 0.18 160)"
    if (v >= 50) return "oklch(0.75 0.15 45)"
    return "oklch(0.65 0.2 20)"
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Video / canvas area */}
      <div
        className={cn(
          "relative overflow-hidden rounded-xl border border-border bg-black",
          isFullscreen ? "fixed inset-4 z-50" : compact ? "aspect-video" : "aspect-video"
        )}
      >
        {/* Hidden video element (source) */}
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover opacity-0 pointer-events-none"
          playsInline
          muted
        />

        {/* Canvas with overlay */}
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

        {/* Fullscreen close backdrop */}
        {isFullscreen && (
          <button
            onClick={() => setIsFullscreen(false)}
            className="absolute inset-0 -z-10"
            aria-label="Close fullscreen"
          />
        )}
      </div>

      {/* Analysis scores (only shown when streaming) */}
      {status === "streaming" && !compact && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Gesture", value: analysis.gestureScore },
            { label: "Eye Contact", value: analysis.eyeContact },
            { label: "Posture", value: analysis.postureScore },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-lg border border-border bg-secondary/30 p-3 text-center">
              <div className={cn("text-xl font-bold tabular-nums transition-all duration-500", scoreColor(value))}>
                {value}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{label}</div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${value}%`, backgroundColor: scoreBarColor(value) }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Expression label */}
      {status === "streaming" && !compact && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-4 py-3">
          <span className="text-sm text-muted-foreground">Detected Expression</span>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-accent">{analysis.expressionLabel}</span>
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent">
              {Math.round(analysis.expressionConfidence * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
