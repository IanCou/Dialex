"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { useWebRTC } from "@/hooks/use-webrtc"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Video, VideoOff, PhoneOff, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

export default function WebRTCTestPage() {
  const [roomInput, setRoomInput] = useState("test-room")
  const [peerInput, setPeerInput] = useState("")
  const [activeRoom, setActiveRoom] = useState<string | null>(null)

  const { localStream, remoteStream, connectionState, startLocalStream, hangUp } =
    useWebRTC({ roomId: activeRoom, peerId: peerInput })

  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)

  // Attach local stream to video element
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream
    }
  }, [localStream])

  // Attach remote stream to video element
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream
    }
  }, [remoteStream])

  const handleJoin = useCallback(async () => {
    if (!roomInput.trim() || !peerInput.trim()) return
    await startLocalStream()
    setActiveRoom(roomInput.trim())
  }, [roomInput, peerInput, startLocalStream])

  const handleLeave = useCallback(() => {
    hangUp()
    setActiveRoom(null)
  }, [hangUp])

  const stateBadge = {
    new: { label: "Waiting", className: "bg-secondary text-secondary-foreground" },
    connecting: { label: "Connecting", className: "bg-[oklch(0.75_0.15_45)] text-white" },
    connected: { label: "Connected", className: "bg-[oklch(0.7_0.18_160)] text-white" },
    disconnected: { label: "Disconnected", className: "bg-secondary text-secondary-foreground" },
    failed: { label: "Failed", className: "bg-destructive text-destructive-foreground" },
  }[connectionState]

  return (
    <div className="container mx-auto max-w-5xl p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">WebRTC Stream Test</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Open this page in two tabs with the same Room ID but different Peer IDs. Click Join on both.
        </p>
      </div>

      {/* Controls */}
      <Card className="border-border bg-card">
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Room ID</label>
              <Input
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="e.g. test-room"
                disabled={!!activeRoom}
                className="w-48"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Peer ID</label>
              <Input
                value={peerInput}
                onChange={(e) => setPeerInput(e.target.value)}
                placeholder="e.g. alice"
                disabled={!!activeRoom}
                className="w-48"
              />
            </div>
            {!activeRoom ? (
              <Button
                onClick={handleJoin}
                disabled={!roomInput.trim() || !peerInput.trim()}
              >
                <Video className="mr-2 size-4" />
                Join Room
              </Button>
            ) : (
              <Button onClick={handleLeave} variant="destructive">
                <PhoneOff className="mr-2 size-4" />
                Leave
              </Button>
            )}
            {activeRoom && (
              <Badge className={cn("ml-auto", stateBadge.className)}>
                {connectionState === "connecting" && (
                  <Loader2 className="mr-1 size-3 animate-spin" />
                )}
                {stateBadge.label}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Video panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Local */}
        <Card className="border-border bg-card">
          <CardHeader className="py-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Video className="size-4 text-accent" />
              Local (You)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
                style={{ transform: "scaleX(-1)" }}
              />
              {!localStream && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <VideoOff className="size-10 text-muted-foreground" />
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Remote */}
        <Card className="border-border bg-card">
          <CardHeader className="py-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Video className="size-4 text-accent" />
              Remote (Opponent)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="h-full w-full object-cover"
              />
              {!remoteStream && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <VideoOff className="size-10 text-muted-foreground" />
                  {activeRoom && (
                    <p className="text-xs text-muted-foreground">
                      Waiting for opponent to join...
                    </p>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
