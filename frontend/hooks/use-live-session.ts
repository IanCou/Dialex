"use client";

import { useRef, useState, useCallback, useEffect } from "react";

// ---------------------------------------------------------------------------
// SpeechRecognition type declarations (not universally available in TS DOM lib)
// ---------------------------------------------------------------------------

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface EmotionScore {
  name: string;
  score: number;
}

export interface LiveSessionSnapshot {
  /** Confirmed transcript text accumulated during this speaking turn. */
  finalTranscript: string;
  /** Most recent emotion scores from Hume (sorted by score desc). */
  emotions: EmotionScore[];
}

export interface UseLiveSessionReturn {
  // ── state ──────────────────────────────────────────────────────────────
  /** True once the backend WebSocket + Hume WS are both ready. */
  isConnected: boolean;
  /** True while the microphone is open and audio is being streamed. */
  isRecording: boolean;
  /**
   * Partial / in-progress text from the current utterance.
   * May change or be replaced until the utterance is marked final.
   */
  interimTranscript: string;
  /**
   * Immutable text from utterances that have been finalised by the
   * speech recogniser.  Resets on every call to `start()`.
   */
  finalTranscript: string;
  /** Latest aggregated Hume emotion scores. Updates ~every 3 s while recording. */
  emotions: EmotionScore[];
  error: string | null;

  // ── controls ───────────────────────────────────────────────────────────
  /**
   * Open the microphone, connect to the backend streaming WebSocket, and
   * start the Web Speech API recogniser.
   * Resolves when the connection is fully ready (backend replies "ready").
   * Rejects (sets `error`) on permission denial or connection failure.
   */
  start: () => Promise<void>;
  /**
   * Stop recording and close all connections.
   * Returns a snapshot of the final transcript + emotions captured during
   * this speaking turn — safe to read even after state has been cleared.
   */
  stop: () => LiveSessionSnapshot;
  /** Clear transcript / emotion state without stopping the session. */
  reset: () => void;
  clearError: () => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const CHUNK_INTERVAL_MS = 3_000; // send an audio chunk every 3 seconds

// Derive WebSocket base URL from the HTTP API base URL.
const WS_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000")
  .replace(/^https/, "wss")
  .replace(/^http/, "ws")
  .replace(/\/$/, "");

// Hume emotion colour palette (cycles for up to 8 visible emotions).
export const EMOTION_COLORS = [
  "oklch(0.7 0.18 160)",
  "oklch(0.65 0.2 280)",
  "oklch(0.7 0.2 200)",
  "oklch(0.75 0.15 45)",
  "oklch(0.7 0.18 30)",
  "oklch(0.65 0.18 320)",
  "oklch(0.72 0.16 100)",
  "oklch(0.68 0.2 240)",
];

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useLiveSession(): UseLiveSessionReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [emotions, setEmotions] = useState<EmotionScore[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Always-current refs so callbacks don't capture stale closures
  const isRecordingRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const emotionsRef = useRef<EmotionScore[]>([]);

  // Infrastructure refs
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const chunkTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pcmBufferRef = useRef<Float32Array[]>([]);

  // Keep refs in sync with state
  useEffect(() => {
    finalTranscriptRef.current = finalTranscript;
  }, [finalTranscript]);
  useEffect(() => {
    emotionsRef.current = emotions;
  }, [emotions]);

  // ── helpers ──────────────────────────────────────────────────────────────

  const clearError = useCallback(() => setError(null), []);

  const reset = useCallback(() => {
    setFinalTranscript("");
    setInterimTranscript("");
    setEmotions([]);
    finalTranscriptRef.current = "";
    emotionsRef.current = [];
    pcmBufferRef.current = [];
  }, []);

  /** Encode accumulated PCM float32 samples as a 16-bit mono WAV and send. */
  const flushAudioChunk = useCallback(() => {
    const ws = wsRef.current;
    const chunks = pcmBufferRef.current.splice(0);

    if (!ws || ws.readyState !== WebSocket.OPEN || chunks.length === 0) return;

    const sampleRate = audioCtxRef.current?.sampleRate ?? 48_000;
    const totalSamples = chunks.reduce((n, c) => n + c.length, 0);
    const pcm = new Float32Array(totalSamples);
    let offset = 0;
    for (const chunk of chunks) {
      pcm.set(chunk, offset);
      offset += chunk.length;
    }
    const wav = encodeWav(pcm, sampleRate);
    ws.send(wav);
  }, []);

  // ── teardown ─────────────────────────────────────────────────────────────

  /** Shut everything down and return a snapshot of current session data. */
  const teardown = useCallback((): LiveSessionSnapshot => {
    const snapshot: LiveSessionSnapshot = {
      finalTranscript: finalTranscriptRef.current,
      emotions: emotionsRef.current,
    };

    isRecordingRef.current = false;

    // Cancel the periodic chunk timer
    if (chunkTimerRef.current !== null) {
      clearInterval(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }

    // Flush any remaining audio before closing
    flushAudioChunk();

    // Speech recognition
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;

    // Audio graph
    try {
      processorRef.current?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      sourceRef.current?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      audioCtxRef.current?.close();
    } catch {
      /* ignore */
    }
    processorRef.current = null;
    sourceRef.current = null;
    audioCtxRef.current = null;

    // Media stream
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    // WebSocket
    try {
      wsRef.current?.close(1000);
    } catch {
      /* ignore */
    }
    wsRef.current = null;

    setIsRecording(false);
    setIsConnected(false);
    pcmBufferRef.current = [];

    return snapshot;
  }, [flushAudioChunk]);

  const stop = useCallback((): LiveSessionSnapshot => {
    return teardown();
  }, [teardown]);

  // ── start ─────────────────────────────────────────────────────────────────

  const start = useCallback(async (): Promise<void> => {
    setError(null);
    reset();

    // ── 1. Microphone ──────────────────────────────────────────────────────
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access was denied. Please allow microphone access and try again."
          : err instanceof DOMException && err.name === "NotFoundError"
            ? "No microphone found. Please connect a microphone and try again."
            : err instanceof Error
              ? err.message
              : "Failed to access the microphone.";
      setError(msg);
      throw new Error(msg);
    }
    streamRef.current = stream;

    // ── 2. Backend WebSocket → Hume ────────────────────────────────────────
    const ws = new WebSocket(`${WS_BASE}/api/ws/stream`);
    wsRef.current = ws;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          new Error("Timed out waiting for the analysis server to connect."),
        );
      }, 15_000);

      ws.onopen = () => {
        // Wait for the "ready" message (backend opens its own Hume WS first)
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === "ready") {
            clearTimeout(timeout);
            resolve();
          } else if (msg.type === "emotions") {
            const incoming: EmotionScore[] = msg.emotions ?? [];
            setEmotions(incoming);
            emotionsRef.current = incoming;
          } else if (msg.type === "error") {
            setError(msg.message as string);
          }
        } catch {
          // ignore parse errors
        }
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        reject(
          new Error(
            "Could not connect to the analysis server. Is the backend running?",
          ),
        );
      };

      ws.onclose = () => {
        setIsConnected(false);
        setIsRecording(false);
        isRecordingRef.current = false;
      };
    });

    // Replace the one-time onmessage with the ongoing handler
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        if (msg.type === "emotions") {
          const incoming: EmotionScore[] = msg.emotions ?? [];
          setEmotions(incoming);
          emotionsRef.current = incoming;
        } else if (msg.type === "error") {
          setError(msg.message as string);
        }
      } catch {
        // ignore
      }
    };

    setIsConnected(true);

    // ── 3. AudioContext + ScriptProcessorNode ──────────────────────────────
    // ScriptProcessorNode is deprecated but still universally supported and
    // far simpler than AudioWorklet for a streaming-to-server use-case.
    const audioCtx = new AudioContext();
    await audioCtx.resume();
    audioCtxRef.current = audioCtx;

    const source = audioCtx.createMediaStreamSource(stream);
    sourceRef.current = source;

    // 4096-sample buffer ≈ 85 ms at 48 kHz — small enough for smooth capture
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (e) => {
      if (!isRecordingRef.current) return;
      // Copy immediately — the underlying buffer is recycled after the handler
      const input = e.inputBuffer.getChannelData(0);
      pcmBufferRef.current.push(new Float32Array(input));
    };

    // Must connect to destination for onaudioprocess to fire in all browsers
    source.connect(processor);
    processor.connect(audioCtx.destination);

    // ── 4. Web Speech API (transcript) ────────────────────────────────────
    const SpeechRecognitionCtor: SpeechRecognitionConstructor | undefined =
      typeof window !== "undefined"
        ? (window.SpeechRecognition ?? window.webkitSpeechRecognition)
        : undefined;

    if (SpeechRecognitionCtor) {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";
        let finalChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const r = event.results[i];
          if (r.isFinal) {
            finalChunk += r[0].transcript;
          } else {
            interim += r[0].transcript;
          }
        }
        if (finalChunk) {
          setFinalTranscript((prev) => {
            const updated = prev + finalChunk;
            finalTranscriptRef.current = updated;
            return updated;
          });
        }
        setInterimTranscript(interim);
      };

      recognition.onerror = (e: SpeechRecognitionErrorEvent) => {
        // "aborted" fires when we call recognition.stop() ourselves — ignore it
        if (e.error !== "aborted" && e.error !== "no-speech") {
          setError(`Speech recognition error: ${e.error}`);
        }
      };

      recognition.onend = () => {
        // In continuous mode the browser can still stop spontaneously;
        // restart automatically while we're still recording.
        if (isRecordingRef.current && recognitionRef.current === recognition) {
          try {
            recognition.start();
          } catch {
            /* already starting */
          }
        }
      };

      try {
        recognition.start();
      } catch {
        // Not fatal — emotions still work without transcript
        setError(
          "Speech recognition is not available in this browser. Emotion analysis will continue.",
        );
      }
    }

    // ── 5. Periodic audio chunk flush ─────────────────────────────────────
    chunkTimerRef.current = setInterval(flushAudioChunk, CHUNK_INTERVAL_MS);

    isRecordingRef.current = true;
    setIsRecording(true);
  }, [reset, flushAudioChunk]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      // Suppress state updates during unmount — just tear down infrastructure
      isRecordingRef.current = false;
      if (chunkTimerRef.current !== null) clearInterval(chunkTimerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      try {
        processorRef.current?.disconnect();
      } catch {
        /* ignore */
      }
      try {
        sourceRef.current?.disconnect();
      } catch {
        /* ignore */
      }
      try {
        audioCtxRef.current?.close();
      } catch {
        /* ignore */
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        wsRef.current?.close(1000);
      } catch {
        /* ignore */
      }
    };
  }, []);

  return {
    isConnected,
    isRecording,
    interimTranscript,
    finalTranscript,
    emotions,
    error,
    start,
    stop,
    reset,
    clearError,
  };
}

// ---------------------------------------------------------------------------
// WAV encoding
// ---------------------------------------------------------------------------

/**
 * Encode a Float32 mono PCM array as a 16-bit little-endian WAV file.
 * The resulting ArrayBuffer is a complete, valid WAV that Hume can process.
 */
function encodeWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const NUM_CHANNELS = 1;
  const BITS_PER_SAMPLE = 16;
  const blockAlign = NUM_CHANNELS * (BITS_PER_SAMPLE / 8);
  const byteRate = sampleRate * blockAlign;
  const dataLength = pcm.length * 2; // 2 bytes per 16-bit sample
  const buffer = new ArrayBuffer(44 + dataLength);
  const v = new DataView(buffer);

  // RIFF chunk
  writeStr(v, 0, "RIFF");
  v.setUint32(4, 36 + dataLength, true);
  writeStr(v, 8, "WAVE");

  // fmt sub-chunk
  writeStr(v, 12, "fmt ");
  v.setUint32(16, 16, true); // PCM chunk size
  v.setUint16(20, 1, true); // AudioFormat = PCM
  v.setUint16(22, NUM_CHANNELS, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, byteRate, true);
  v.setUint16(32, blockAlign, true);
  v.setUint16(34, BITS_PER_SAMPLE, true);

  // data sub-chunk
  writeStr(v, 36, "data");
  v.setUint32(40, dataLength, true);

  // Convert float32 → int16
  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function writeStr(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
