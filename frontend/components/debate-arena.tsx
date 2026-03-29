"use client"

import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useDebateStream } from "@/hooks/use-debate-stream"
import { useAudioPipeline } from "@/hooks/use-audio-pipeline"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Mic, MicOff, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface Player {
  id: string
  name: string
  avatar: string | null
}

interface DebateArenaProps {
  roomId: string
  userId: string
  token: string
  currentUser: Player
  opponent: Player
  isSpeaking?: boolean
  currentSpeaker?: "user" | "opponent" | null
}

export function DebateArena({
  roomId,
  userId,
  token,
  currentUser,
  opponent,
  isSpeaking,
  currentSpeaker,
}: DebateArenaProps) {
  const router = useRouter()
  const { localVideoRef, remoteVideoRef, localStream } = useDebateStream({
    roomId,
    userId,
    token,
  })

  // Start the audio pipeline
  useAudioPipeline(localStream, token)

  // -- Video Recording Logic --
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const [recordedChunks, setRecordedChunks] = useState<Blob[]>([])
  const [isEnding, setIsEnding] = useState(false)

  useEffect(() => {
    if (localStream && !mediaRecorderRef.current) {
      const recorder = new MediaRecorder(localStream, {
        mimeType: "video/webm; codecs=vp8",
      })
      
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          setRecordedChunks((prev) => [...prev, event.data])
        }
      }
      
      recorder.start(1000) // Collect 1s chunks
      mediaRecorderRef.current = recorder
    }
  }, [localStream])

  const handleEndDebate = async () => {
    if (!mediaRecorderRef.current) return
    setIsEnding(true)
    toast.info("Saving recording and processing analytics...")

    mediaRecorderRef.current.onstop = async () => {
      const blob = new Blob(recordedChunks, { type: "video/webm" })
      const formData = new FormData()
      formData.append("file", blob, `debate_${roomId}.webm`)

      try {
        const { getBackendUrl } = await import("@/lib/config")
        const response = await fetch(`${getBackendUrl()}/api/debate/${roomId}/upload-recording`, {
          method: "POST",
          body: formData,
        })

        if (response.ok) {
          toast.success("Recording uploaded! Redirecting to review...")
          router.push(`/debate/${roomId}/review`)
        } else {
          toast.error("Failed to upload recording.")
          setIsEnding(false)
        }
      } catch (error) {
        console.error("Upload error:", error)
        toast.error("An error occurred during upload.")
        setIsEnding(false)
      }
    }

    mediaRecorderRef.current.stop()
  }

  return (
    <div className="flex flex-col gap-6 w-full max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row gap-4 aspect-video sm:aspect-auto sm:h-[400px]">
        {/* Local User */}
        <Card className="flex-1 relative overflow-hidden border-border bg-black rounded-xl">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={cn(
              "w-full h-full object-cover transition-opacity duration-300",
              localStream ? "opacity-100" : "opacity-0"
            )}
            style={{ transform: "scaleX(-1)" }} // mirror for local video
          />
          
          <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3">
            <Avatar className="size-10 border-2 border-accent">
              <AvatarImage src={currentUser.avatar || undefined} />
              <AvatarFallback className="bg-accent text-accent-foreground">
                {currentUser.name.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="bg-black/50 backdrop-blur-md px-3 py-1 rounded-md text-white text-sm font-medium shadow-sm">
              You ({currentUser.name})
            </div>
            {currentSpeaker === "user" && (
              <div className="ml-auto bg-accent/80 text-white rounded-full p-2 animate-pulse">
                <Mic className="size-4" />
              </div>
            )}
          </div>
        </Card>

        {/* Remote Opponent */}
        <Card className="flex-1 relative overflow-hidden border-border bg-black rounded-xl">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover absolute inset-0 z-0"
          />
          
          <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3 z-10">
            <Avatar className="size-10 border-2 border-destructive">
              <AvatarImage src={opponent.avatar || undefined} />
              <AvatarFallback className="bg-destructive text-destructive-foreground">
                {opponent.name.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="bg-black/50 backdrop-blur-md px-3 py-1 rounded-md text-white text-sm font-medium shadow-sm">
              {opponent.name}
            </div>
            {currentSpeaker === "opponent" && (
              <div className="ml-auto bg-destructive/80 text-white rounded-full p-2 animate-pulse">
                <Mic className="size-4" />
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="flex justify-center">
        <Button 
          variant="destructive" 
          size="lg" 
          onClick={handleEndDebate} 
          disabled={isEnding || !localStream}
          className="gap-2 px-8 py-6 text-lg font-bold rounded-full shadow-lg hover:scale-105 transition-transform"
        >
          <Square className="size-5 fill-current" />
          {isEnding ? "Processing..." : "End Debate"}
        </Button>
      </div>
    </div>
  )
}

