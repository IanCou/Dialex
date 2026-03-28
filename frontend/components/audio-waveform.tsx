"use client"

import { useEffect, useRef } from "react"

interface AudioWaveformProps {
  isActive: boolean
  className?: string
}

export function AudioWaveform({ isActive, className }: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)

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

    let phase = 0

    const draw = () => {
      ctx.clearRect(0, 0, rect.width, rect.height)

      for (let i = 0; i < bars; i++) {
        const x = i * (barWidth + 2) + 1

        let height
        if (isActive) {
          // Create a wave-like pattern with some randomness
          const baseHeight = Math.sin(i * 0.3 + phase) * 0.5 + 0.5
          const variation = Math.sin(i * 0.5 + phase * 1.5) * 0.3
          const random = Math.random() * 0.2
          height = (baseHeight + variation + random) * (rect.height * 0.8)
          height = Math.max(4, height)
        } else {
          height = 4
        }

        const y = centerY - height / 2

        // Create gradient for each bar
        const gradient = ctx.createLinearGradient(x, y, x, y + height)
        if (isActive) {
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

      phase += 0.1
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
