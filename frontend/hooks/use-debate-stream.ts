import { useEffect, useRef, useState } from "react"

interface UseDebateStreamOptions {
  roomId: string
  userId: string
  token: string
  onRemoteStream?: (stream: MediaStream) => void
}

export function useDebateStream({
  roomId,
  userId,
  token,
  onRemoteStream,
}: UseDebateStreamOptions) {
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const peerIdRef = useRef<string | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)

  const ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }]

  useEffect(() => {
    let localStream: MediaStream

    async function init() {
      try {
        // 1. Get local media
        localStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        })
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStream
        }
        setLocalStream(localStream)

        // 2. Connect to signaling server
        // We import it here or at top.
        const { getSignalingUrl } = await import("@/lib/config");
        const signalingUrl = getSignalingUrl()
        const ws = new WebSocket(
          `${signalingUrl}/api/ws/signal/${roomId}?token=${token}`
        )
        wsRef.current = ws

        // 3. Create RTCPeerConnection
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
        pcRef.current = pc

        // Add local tracks to peer connection
        localStream.getTracks().forEach((track) => pc.addTrack(track, localStream))

        // Handle incoming remote tracks
        pc.ontrack = (event) => {
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = event.streams[0]
          }
          onRemoteStream?.(event.streams[0])
        }

        // Send ICE candidates to peer via signaling
        pc.onicecandidate = (event) => {
          if (event.candidate && peerIdRef.current) {
            ws.send(
              JSON.stringify({
                type: "ice",
                to: peerIdRef.current,
                payload: event.candidate,
              })
            )
          }
        }

        // Handle signaling messages
        ws.onmessage = async (event) => {
          const msg = JSON.parse(event.data)

          if (msg.type === "peer-joined") {
            // We are the initiator — create and send offer
            peerIdRef.current = msg.from
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            ws.send(
              JSON.stringify({ type: "offer", to: msg.from, payload: offer })
            )
          }

          if (msg.type === "offer") {
            peerIdRef.current = msg.from
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload))
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            ws.send(
              JSON.stringify({ type: "answer", to: msg.from, payload: answer })
            )
          }

          if (msg.type === "answer") {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload))
          }

          if (msg.type === "ice") {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload))
          }

          if (msg.type === "peer-left") {
            if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null
            peerIdRef.current = null
          }
        }
      } catch (e) {
        console.error("Failed to access media devices:", e)
      }
    }

    init()

    return () => {
      localStream?.getTracks().forEach((t) => t.stop())
      pcRef.current?.close()
      wsRef.current?.close()
    }
  }, [roomId, userId, token])

  return { localVideoRef, remoteVideoRef, localStream }
}
