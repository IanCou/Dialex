"use client"

import { useEffect, useRef } from "react"

interface SkillData {
  label: string
  value: number
  maxValue: number
}

interface SkillRadarProps {
  skills: SkillData[]
  size?: number
}

export function SkillRadar({ skills, size = 300 }: SkillRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.scale(dpr, dpr)

    const centerX = size / 2
    const centerY = size / 2
    const radius = size * 0.38

    // Clear canvas
    ctx.clearRect(0, 0, size, size)

    const numSkills = skills.length
    const angleStep = (Math.PI * 2) / numSkills

    // Draw concentric circles (grid)
    const levels = 5
    for (let i = 1; i <= levels; i++) {
      const levelRadius = (radius / levels) * i
      ctx.beginPath()
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)"
      ctx.lineWidth = 1
      for (let j = 0; j < numSkills; j++) {
        const angle = j * angleStep - Math.PI / 2
        const x = centerX + Math.cos(angle) * levelRadius
        const y = centerY + Math.sin(angle) * levelRadius
        if (j === 0) {
          ctx.moveTo(x, y)
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.closePath()
      ctx.stroke()
    }

    // Draw axis lines
    for (let i = 0; i < numSkills; i++) {
      const angle = i * angleStep - Math.PI / 2
      ctx.beginPath()
      ctx.moveTo(centerX, centerY)
      ctx.lineTo(
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius
      )
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)"
      ctx.lineWidth = 1
      ctx.stroke()
    }

    // Draw data polygon
    ctx.beginPath()
    for (let i = 0; i < numSkills; i++) {
      const angle = i * angleStep - Math.PI / 2
      const value = skills[i].value / skills[i].maxValue
      const pointRadius = radius * value
      const x = centerX + Math.cos(angle) * pointRadius
      const y = centerY + Math.sin(angle) * pointRadius
      if (i === 0) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
    }
    ctx.closePath()

    // Fill with gradient
    const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius)
    gradient.addColorStop(0, "rgba(168, 85, 247, 0.4)")
    gradient.addColorStop(1, "rgba(168, 85, 247, 0.1)")
    ctx.fillStyle = gradient
    ctx.fill()

    // Stroke the polygon
    ctx.strokeStyle = "rgba(168, 85, 247, 0.8)"
    ctx.lineWidth = 2
    ctx.stroke()

    // Draw data points
    for (let i = 0; i < numSkills; i++) {
      const angle = i * angleStep - Math.PI / 2
      const value = skills[i].value / skills[i].maxValue
      const pointRadius = radius * value
      const x = centerX + Math.cos(angle) * pointRadius
      const y = centerY + Math.sin(angle) * pointRadius

      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fillStyle = "rgb(168, 85, 247)"
      ctx.fill()
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)"
      ctx.lineWidth = 2
      ctx.stroke()
    }

    // Draw labels
    ctx.font = "12px system-ui, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)"

    for (let i = 0; i < numSkills; i++) {
      const angle = i * angleStep - Math.PI / 2
      const labelRadius = radius + 24
      const x = centerX + Math.cos(angle) * labelRadius
      const y = centerY + Math.sin(angle) * labelRadius
      ctx.fillText(skills[i].label, x, y)
    }
  }, [skills, size])

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="mx-auto"
    />
  )
}
