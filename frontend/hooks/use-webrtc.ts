"use client"

import { useCallback, useEffect, useRef, useState } from "react"

const WS_URL =
  process.env.NEXT_PUBLIC_BACKEND_WS_URL ?? "ws://localhost:8000"

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
}

type ConnectionState = "new" | "connecting" | "connected" | "disconnected" | "failed"

interface UseWebRTCOptions {
  roomId: string | null // null = don't connect yet
  peerId: string
}

export function useWebRTC({ roomId, peerId }: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [connectionState, setConnectionState] = useState<ConnectionState>("new")

  const wsRef = useRef<WebSocket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)

  // Keep ref in sync with state so callbacks can read the latest value
  localStreamRef.current = localStream

  // ── Helpers ──────────────────────────────────────────────────────

  const sendSignal = useCallback((message: Record<string, unknown>) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message))
    }
  }, [])

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection(RTC_CONFIG)
    pcRef.current = pc

    // Add local tracks to the connection
    const stream = localStreamRef.current
    if (stream) {
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream)
      }
    }

    // Capture remote tracks
    const remote = new MediaStream()
    setRemoteStream(remote)

    pc.ontrack = (event) => {
      for (const track of event.streams[0]?.getTracks() ?? []) {
        remote.addTrack(track)
      }
      // Force React to pick up the updated stream
      setRemoteStream(new MediaStream(remote.getTracks()))
    }

    // Relay ICE candidates to the other peer via signaling
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal({
          type: "ice_candidate",
          candidate: event.candidate.toJSON(),
        })
      }
    }

    // Track connection state
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === "connected") setConnectionState("connected")
      else if (state === "connecting") setConnectionState("connecting")
      else if (state === "disconnected") setConnectionState("disconnected")
      else if (state === "failed") setConnectionState("failed")
    }

    return pc
  }, [sendSignal])

  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close()
      pcRef.current = null
    }
    setRemoteStream(null)
    setConnectionState("new")
  }, [])

  // ── Signaling WebSocket message handler ──────────────────────────

  const handleSignalingMessage = useCallback(
    async (data: Record<string, unknown>) => {
      const type = data.type as string

      if (type === "peer_joined") {
        // We are the caller — create offer
        const pc = createPeerConnection()
        setConnectionState("connecting")
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        sendSignal({ type: "offer", sdp: offer.sdp })
      }

      if (type === "offer") {
        // We are the callee — create answer
        const pc = createPeerConnection()
        setConnectionState("connecting")
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: "offer", sdp: data.sdp as string })
        )
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        sendSignal({ type: "answer", sdp: answer.sdp })
      }

      if (type === "answer") {
        const pc = pcRef.current
        if (pc) {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: "answer", sdp: data.sdp as string })
          )
        }
      }

      if (type === "ice_candidate") {
        const pc = pcRef.current
        if (pc && data.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate as RTCIceCandidateInit))
        }
      }

      if (type === "peer_left") {
        closePeerConnection()
      }

      if (type === "room_full") {
        console.warn("Room is full")
        setConnectionState("failed")
      }
    },
    [createPeerConnection, closePeerConnection, sendSignal],
  )

  // ── Connect to signaling server when roomId + localStream are ready ──

  useEffect(() => {
    if (!roomId || !localStreamRef.current) return

    const ws = new WebSocket(`${WS_URL}/api/signaling/ws?room=${encodeURIComponent(roomId)}&peer=${encodeURIComponent(peerId)}`)
    wsRef.current = ws

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        handleSignalingMessage(data)
      } catch {
        // ignore malformed messages
      }
    }

    ws.onerror = () => {
      console.error("Signaling WebSocket error")
    }

    ws.onclose = () => {
      wsRef.current = null
    }

    return () => {
      // Send leave signal and close
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "leave" }))
        ws.close()
      }
      wsRef.current = null
      closePeerConnection()
    }
  }, [roomId, peerId, localStream, handleSignalingMessage, closePeerConnection])

  // ── Public API ────────────────────────────────────────────────────

  const startLocalStream = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      audio: true,
    })
    setLocalStream(stream)
  }, [])

  const hangUp = useCallback(() => {
    sendSignal({ type: "leave" })
    closePeerConnection()

    // Close signaling socket
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }

    // Stop local media tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop())
      setLocalStream(null)
    }
  }, [sendSignal, closePeerConnection])

  return {
    localStream,
    remoteStream,
    connectionState,
    startLocalStream,
    hangUp,
  }
}
