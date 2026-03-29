"use client"

import { useRef, useEffect, useState, MutableRefObject } from "react"
import { Play, Pause, RotateCcw, Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FeedbackSeekBar } from "./FeedbackSeekBar"
import { FeedbackItem } from "@/hooks/use-analytics"

interface VideoPlayerProps {
  url: string
  feedbackItems: FeedbackItem[]
  onTimeUpdate?: (time: number) => void
  onSeek?: (time: number) => void
  onSeekRef?: MutableRefObject<((time: number) => void) | null>
}

export function VideoPlayer({ url, feedbackItems, onTimeUpdate, onSeek, onSeekRef }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isMuted, setIsMuted] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)
    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime)
      // Also capture duration if it becomes available later
      if (video.duration && isFinite(video.duration) && video.duration !== duration) {
        setDuration(video.duration)
      }
      onTimeUpdate?.(video.currentTime)
    }
    const handleLoadedMetadata = () => {
      if (video.duration && isFinite(video.duration)) {
        setDuration(video.duration)
      } else {
        // WebM from MediaRecorder often has Infinity duration.
        // Workaround: seek to a large value to force the browser to find the real end.
        video.currentTime = 1e10
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked)
          if (isFinite(video.duration)) {
            setDuration(video.duration)
          }
          video.currentTime = 0
        }
        video.addEventListener("seeked", onSeeked)
      }
    }
    const handleDurationChange = () => {
      if (video.duration && isFinite(video.duration)) {
        setDuration(video.duration)
      }
    }
    const handleError = () => {
      console.error("Video load error:", video.error?.message, video.error?.code)
    }

    video.addEventListener("play", handlePlay)
    video.addEventListener("pause", handlePause)
    video.addEventListener("timeupdate", handleTimeUpdate)
    video.addEventListener("loadedmetadata", handleLoadedMetadata)
    video.addEventListener("durationchange", handleDurationChange)
    video.addEventListener("error", handleError)

    return () => {
      video.removeEventListener("play", handlePlay)
      video.removeEventListener("pause", handlePause)
      video.removeEventListener("timeupdate", handleTimeUpdate)
      video.removeEventListener("loadedmetadata", handleLoadedMetadata)
      video.removeEventListener("durationchange", handleDurationChange)
      video.removeEventListener("error", handleError)
    }
  }, [onTimeUpdate])

  // Expose seek function via ref so parent can seek from feedback clicks
  const seekTo = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time
      setCurrentTime(time)
      onSeek?.(time)
    }
  }

  useEffect(() => {
    if (onSeekRef) {
      onSeekRef.current = seekTo
    }
    return () => {
      if (onSeekRef) {
        onSeekRef.current = null
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSeekRef])

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) videoRef.current.pause()
      else videoRef.current.play()
    }
  }

  const handleSeek = (val: number[]) => {
    seekTo(val[0])
  }

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted
    }
  }, [isMuted])

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds) || isNaN(seconds)) return "0:00"
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  return (
    <div className="flex flex-col gap-4 bg-muted/30 p-4 rounded-xl border border-border shadow-inner">
      <div className="relative aspect-video bg-black rounded-lg overflow-hidden group">
        <video 
          ref={videoRef} 
          src={url} 
          crossOrigin="anonymous"
          preload="metadata"
          className="w-full h-full object-contain"
          onClick={togglePlay}
        />
        
        {/* Play/Pause overlay on hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <button 
            onClick={togglePlay} 
            className="flex items-center justify-center size-16 rounded-full bg-white/20 backdrop-blur-sm text-white hover:bg-white/30 transition-colors"
          >
            {isPlaying ? <Pause className="size-8" /> : <Play className="size-8 ml-1" />}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <FeedbackSeekBar 
          currentTime={currentTime} 
          duration={duration} 
          feedbackItems={feedbackItems}
          onSeek={(time: number) => handleSeek([time])}
        />
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button size="icon" variant="ghost" onClick={togglePlay} className="hover:bg-accent">
              {isPlaying ? <Pause className="size-5" /> : <Play className="size-5 ml-1" />}
            </Button>
            <Button size="icon" variant="ghost" onClick={() => videoRef.current && (videoRef.current.currentTime = 0)} className="hover:bg-accent">
              <RotateCcw className="size-5" />
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-sm font-mono text-muted-foreground mr-1">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
            <Button size="icon" variant="ghost" onClick={() => setIsMuted(!isMuted)} className="hover:bg-accent">
              {isMuted ? <VolumeX className="size-5 text-destructive" /> : <Volume2 className="size-5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
