"use client"

import { useEffect, useRef } from "react"

interface AudioWaveformProps {
  isActive: boolean
  /** Pass a live MediaStream to visualize real mic input */
  stream?: MediaStream | null
  className?: string
}

export function AudioWaveform({ isActive, stream, className }: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)

  // Set up / tear down the AnalyserNode when the stream changes
  useEffect(() => {
    // Clean up previous audio context
    if (sourceRef.current) {
      sourceRef.current.disconnect()
      sourceRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close()
      audioCtxRef.current = null
    }
    analyserRef.current = null

    if (!stream || !isActive) return

    try {
      const audioCtx = new AudioContext()
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 128 // 64 frequency bins
      analyser.smoothingTimeConstant = 0.7

      const source = audioCtx.createMediaStreamSource(stream)
      source.connect(analyser)

      audioCtxRef.current = audioCtx
      analyserRef.current = analyser
      sourceRef.current = source
    } catch {
      // Web Audio not supported or stream invalid
    }

    return () => {
      if (sourceRef.current) {
        sourceRef.current.disconnect()
        sourceRef.current = null
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close()
        audioCtxRef.current = null
      }
      analyserRef.current = null
    }
  }, [stream, isActive])

  // Drawing loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    ctx.scale(dpr, dpr)

    const bars = 40
    const barWidth = rect.width / bars - 2
    const centerY = rect.height / 2

    const frequencyData = new Uint8Array(64)

    const draw = () => {
      ctx.clearRect(0, 0, rect.width, rect.height)

      // Read real frequency data if analyser is available
      const hasRealData = isActive && analyserRef.current
      if (hasRealData) {
        analyserRef.current!.getByteFrequencyData(frequencyData)
      }

      for (let i = 0; i < bars; i++) {
        const x = i * (barWidth + 2) + 1

        let height: number
        if (isActive && hasRealData) {
          // Map bar index to frequency bin (skip very low bins, they're often noisy)
          const binIndex = Math.min(Math.floor((i / bars) * frequencyData.length), frequencyData.length - 1)
          const value = frequencyData[binIndex] / 255 // normalize 0-1
          height = Math.max(4, value * rect.height * 0.9)
        } else {
          height = 4
        }

        const y = centerY - height / 2

        const gradient = ctx.createLinearGradient(x, y, x, y + height)
        if (isActive && height > 4) {
          gradient.addColorStop(0, "rgba(168, 85, 247, 0.9)")
          gradient.addColorStop(0.5, "rgba(168, 85, 247, 1)")
          gradient.addColorStop(1, "rgba(168, 85, 247, 0.9)")
        } else {
          gradient.addColorStop(0, "rgba(168, 85, 247, 0.3)")
          gradient.addColorStop(1, "rgba(168, 85, 247, 0.3)")
        }

        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.roundRect(x, y, barWidth, height, 2)
        ctx.fill()
      }

      animationRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [isActive])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: "100%", height: "100%" }}
    />
  )
}
