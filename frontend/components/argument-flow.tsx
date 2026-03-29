"use client"

import { cn } from "@/lib/utils"
import { MessageSquare, CornerDownRight, RotateCcw, HandshakeIcon } from "lucide-react"

/* ── Types ─────────────────────────────────────────────────────────────── */

export interface FlowNode {
  speaker: "user" | "ai"
  claim: string
  type: "argument" | "rebuttal" | "counter" | "concession"
}

export interface FlowThread {
  topic_label: string
  nodes: FlowNode[]
}

export interface ArgumentFlowData {
  threads: FlowThread[]
  source: string
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

const nodeIcon = (type: FlowNode["type"]) => {
  switch (type) {
    case "argument":
      return <MessageSquare className="size-3.5" />
    case "rebuttal":
      return <CornerDownRight className="size-3.5" />
    case "counter":
      return <RotateCcw className="size-3.5" />
    case "concession":
      return <HandshakeIcon className="size-3.5" />
  }
}

const nodeLabel = (type: FlowNode["type"]) => {
  switch (type) {
    case "argument":
      return "Argument"
    case "rebuttal":
      return "Rebuttal"
    case "counter":
      return "Counter"
    case "concession":
      return "Concession"
  }
}

/* ── Component ─────────────────────────────────────────────────────────── */

export function ArgumentFlow({ data }: { data: ArgumentFlowData }) {
  if (data.threads.length === 0) {
    return (
      <p className="text-center text-sm text-muted-foreground py-4">
        No argument threads extracted.
      </p>
    )
  }

  return (
    <div className="space-y-6">
      {data.threads.map((thread, ti) => (
        <div key={ti} className="space-y-0">
          {/* Thread label */}
          <div className="flex items-center gap-2 mb-3">
            <div className="flex size-6 items-center justify-center rounded-full bg-accent/20 text-accent text-xs font-bold">
              {ti + 1}
            </div>
            <span className="text-sm font-semibold">{thread.topic_label}</span>
          </div>

          {/* Nodes */}
          <div className="relative ml-3 border-l-2 border-border pl-5 space-y-0">
            {thread.nodes.map((node, ni) => {
              const isUser = node.speaker === "user"
              const accentColor = isUser
                ? "oklch(0.7 0.18 160)"
                : "oklch(0.65 0.15 280)"
              const bgClass = isUser
                ? "bg-[oklch(0.7_0.18_160/0.08)] border-[oklch(0.7_0.18_160/0.25)]"
                : "bg-[oklch(0.65_0.15_280/0.08)] border-[oklch(0.65_0.15_280/0.25)]"
              const textColorClass = isUser
                ? "text-[oklch(0.7_0.18_160)]"
                : "text-[oklch(0.65_0.15_280)]"

              return (
                <div key={ni} className="relative pb-4 last:pb-0">
                  {/* Connector dot on the line */}
                  <div
                    className="absolute -left-[1.625rem] top-3 size-2.5 rounded-full border-2 border-background"
                    style={{ backgroundColor: accentColor }}
                  />

                  {/* Node card */}
                  <div
                    className={cn(
                      "rounded-lg border p-3 transition-colors",
                      bgClass,
                    )}
                  >
                    {/* Header */}
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={cn("flex items-center gap-1 text-xs font-medium", textColorClass)}>
                        {nodeIcon(node.type)}
                        {nodeLabel(node.type)}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {isUser ? "You" : "AI"}
                      </span>
                    </div>

                    {/* Claim */}
                    <p className="text-sm leading-relaxed">{node.claim}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
