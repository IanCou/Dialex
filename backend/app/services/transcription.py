import os
import asyncio
import json
import base64
import logging
from typing import Optional, Callable, Dict, Any
import websockets
from websockets.client import WebSocketClientProtocol

logger = logging.getLogger(__name__)


class ElevenLabsTranscriptionSession:
    """
    Manages a real-time transcription session with ElevenLabs WebSocket API

    One session per user connection for streaming audio transcription.
    """

    def __init__(
        self,
        api_key: str,
        model_id: str = "scribe_v2",
        language_code: str = "en",
        include_timestamps: bool = True,
        on_transcript: Optional[Callable] = None,
        on_error: Optional[Callable] = None
    ):
        """
        Initialize ElevenLabs transcription session

        Args:
            api_key: ElevenLabs API key
            model_id: Model to use (scribe_v2 recommended)
            language_code: Language code (e.g., 'en' for English)
            include_timestamps: Whether to include word-level timestamps
            on_transcript: Callback for transcript events
            on_error: Callback for errors
        """
        if not api_key:
            raise ValueError("ELEVENLABS_API_KEY is required for transcription")

        self.api_key = api_key
        self.model_id = model_id
        self.language_code = language_code
        self.include_timestamps = include_timestamps
        self.on_transcript = on_transcript
        self.on_error = on_error

        # WebSocket connection
        self.ws: Optional[WebSocketClientProtocol] = None
        self.connected = False
        self.closing = False

        # Statistics
        self.chunks_sent = 0
        self.transcripts_received = 0

        # Build WebSocket URL
        self.ws_url = self._build_ws_url()

        logger.info(f"ElevenLabs transcription session initialized: model={model_id}, lang={language_code}")

    def _build_ws_url(self) -> str:
        """Build ElevenLabs WebSocket URL with query parameters"""
        base_url = "wss://api.elevenlabs.io/v1/speech-to-text/realtime"
        params = [
            f"model_id={self.model_id}",
            f"language_code={self.language_code}",
            f"include_timestamps={'true' if self.include_timestamps else 'false'}",
            "commit_strategy=vad",  # Use Voice Activity Detection for auto-commit
            "enable_logging=true"
        ]
        return f"{base_url}?{'&'.join(params)}"

    async def connect(self):
        """Establish WebSocket connection to ElevenLabs"""
        if self.connected:
            logger.warning("Already connected to ElevenLabs")
            return

        try:
            # Connect with API key in header
            headers = {"xi-api-key": self.api_key}
            self.ws = await websockets.connect(
                self.ws_url,
                additional_headers=headers,
                ping_interval=20,
                ping_timeout=10
            )
            self.connected = True

            logger.info("Connected to ElevenLabs WebSocket")

            # Start listening for responses
            asyncio.create_task(self._listen())

        except Exception as e:
            logger.error(f"Failed to connect to ElevenLabs: {e}")
            self.connected = False
            if self.on_error:
                await self.on_error(f"ElevenLabs connection failed: {e}")
            raise

    async def _listen(self):
        """Listen for transcript responses from ElevenLabs"""
        try:
            while self.connected and self.ws and not self.closing:
                try:
                    message = await self.ws.recv()
                    data = json.loads(message)

                    # Handle different message types
                    msg_type = data.get("type")

                    if msg_type == "session_initialized":
                        logger.info(f"ElevenLabs session initialized: {data}")

                    elif msg_type == "partial_transcript":
                        # Streaming partial transcript (real-time)
                        text = data.get("text", "")
                        self.transcripts_received += 1

                        logger.debug(f"Partial transcript: {text}")

                        if self.on_transcript:
                            await self.on_transcript({
                                "type": "partial",
                                "text": text,
                                "is_final": False,
                                "confidence": data.get("confidence"),
                                "words": None
                            })

                    elif msg_type == "committed":
                        # Final transcript with word-level timestamps
                        text = data.get("text", "")
                        words = data.get("words", [])

                        logger.info(f"Final transcript: {text} ({len(words)} words)")

                        if self.on_transcript:
                            await self.on_transcript({
                                "type": "final",
                                "text": text,
                                "is_final": True,
                                "confidence": 1.0,
                                "words": words  # List of {text, start, end, speaker_id}
                            })

                    elif msg_type == "error":
                        error_msg = data.get("message", "Unknown error")
                        logger.error(f"ElevenLabs error: {error_msg}")

                        if self.on_error:
                            await self.on_error(f"ElevenLabs API error: {error_msg}")

                    else:
                        logger.debug(f"Unknown message type: {msg_type} - {data}")

                except websockets.exceptions.ConnectionClosed:
                    logger.warning("ElevenLabs connection closed")
                    self.connected = False
                    break
                except json.JSONDecodeError as e:
                    logger.error(f"Invalid JSON from ElevenLabs: {e}")
                except Exception as e:
                    logger.error(f"Error processing ElevenLabs message: {e}")

        except Exception as e:
            logger.error(f"Fatal error in ElevenLabs listener: {e}")
            self.connected = False

    async def send_audio_chunk(self, audio_pcm: bytes, sample_rate: int = 16000):
        """
        Send audio chunk to ElevenLabs for transcription

        Args:
            audio_pcm: PCM audio data (16-bit, mono)
            sample_rate: Sample rate in Hz (default: 16000)
        """
        if not self.connected or not self.ws:
            raise RuntimeError("Not connected to ElevenLabs. Call connect() first.")

        try:
            # Encode audio to Base64
            audio_base64 = base64.b64encode(audio_pcm).decode('utf-8')

            # Prepare message
            message = {
                "input_audio_chunk": {
                    "audio_base_64": audio_base64,
                    "sample_rate": sample_rate,
                    "commit": False  # Let VAD handle auto-commit
                }
            }

            # Send to ElevenLabs
            await self.ws.send(json.dumps(message))
            self.chunks_sent += 1

            logger.debug(f"Sent audio chunk: {len(audio_pcm)} bytes (chunk #{self.chunks_sent})")

        except Exception as e:
            logger.error(f"Error sending audio chunk: {e}")
            if self.on_error:
                await self.on_error(f"Failed to send audio: {e}")
            raise

    async def close(self):
        """Close the ElevenLabs WebSocket connection"""
        if self.closing:
            return

        self.closing = True
        self.connected = False

        if self.ws:
            try:
                await self.ws.close()
                logger.info(f"ElevenLabs connection closed. Stats: {self.chunks_sent} chunks sent, {self.transcripts_received} transcripts received")
            except Exception as e:
                logger.error(f"Error closing ElevenLabs connection: {e}")

        self.ws = None

    def get_stats(self) -> Dict[str, Any]:
        """Get session statistics"""
        return {
            "connected": self.connected,
            "chunks_sent": self.chunks_sent,
            "transcripts_received": self.transcripts_received,
            "model": self.model_id,
            "language": self.language_code
        }


def create_transcription_session(
    api_key: Optional[str] = None,
    **kwargs
) -> ElevenLabsTranscriptionSession:
    """
    Factory function to create a new transcription session

    Args:
        api_key: ElevenLabs API key (defaults to env variable)
        **kwargs: Additional arguments for ElevenLabsTranscriptionSession

    Returns:
        ElevenLabsTranscriptionSession instance

    Raises:
        ValueError: If API key is not provided
    """
    if api_key is None:
        api_key = os.getenv("ELEVENLABS_API_KEY")

    # Debug logging
    logger.debug(f"create_transcription_session - API key provided: {bool(api_key)}, Length: {len(api_key) if api_key else 0}")

    if not api_key or api_key.strip() == "":
        raise ValueError(
            "Transcription unavailable: ELEVENLABS_API_KEY not configured. "
            "Please add your ElevenLabs API key to the .env file."
        )

    return ElevenLabsTranscriptionSession(api_key=api_key, **kwargs)
