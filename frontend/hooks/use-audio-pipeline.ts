import { useEffect } from "react"
import { getBackendWsUrl } from "@/lib/config"

export function useAudioPipeline(stream: MediaStream | null, token: string) {
  useEffect(() => {
    if (!stream) return

    const audioContext = new AudioContext()
    
    // Check if the stream actually has audio tracks
    if (stream.getAudioTracks().length === 0) {
      console.warn("No audio tracks found in stream")
      return
    }

    const source = audioContext.createMediaStreamSource(stream)

    // Use only audio track for the analysis WebSocket
    const audioOnlyStream = new MediaStream(stream.getAudioTracks())
    const recorder = new MediaRecorder(audioOnlyStream, {
      mimeType: "audio/webm;codecs=opus",
    })

    const signalingUrl = getBackendWsUrl()
    const ws = new WebSocket(`${signalingUrl}/api/ws/audio?token=${token}`)

    recorder.ondataavailable = (e) => {
      if (ws.readyState === WebSocket.OPEN && e.data.size > 0) {
        ws.send(e.data)
      }
    }

    ws.onopen = () => recorder.start(1000) // 1s chunks to STT

    return () => {
      if (recorder.state !== "inactive") recorder.stop()
      if (ws.readyState === WebSocket.OPEN) ws.close()
      if (audioContext.state !== "closed") audioContext.close()
    }
  }, [stream, token])
}
