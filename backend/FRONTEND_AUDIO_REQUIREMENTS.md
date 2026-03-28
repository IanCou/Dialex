# Frontend Audio Requirements for Real-Time Transcription

This document specifies the exact audio format requirements for the frontend to send audio to the backend for real-time transcription with ElevenLabs.

---

## Audio Format Specifications

### Required Format: PCM (Pulse Code Modulation)

**Sample Rate:** 16000 Hz (16 kHz)
**Bit Depth:** 16-bit
**Channels:** Mono (1 channel)
**Byte Order:** Little-endian
**Encoding:** Linear PCM (no compression)

### Why These Specifications?

- **16 kHz:** Optimal for speech recognition (ElevenLabs recommendation)
- **16-bit:** Standard audio quality for speech
- **Mono:** Single channel sufficient for speech, reduces data size
- **PCM:** Uncompressed format required by ElevenLabs

---

## Frontend Implementation Guide

### Step 1: Capture Audio with MediaRecorder

```javascript
// Request microphone access
const stream = await navigator.mediaDevices.getUserMedia({
  audio: {
    channelCount: 1,        // Mono
    sampleRate: 16000,      // 16 kHz
    echoCancellation: true, // Recommended for clarity
    noiseSuppression: true  // Recommended for clarity
  }
});

// Create AudioContext for processing
const audioContext = new AudioContext({ sampleRate: 16000 });
const source = audioContext.createMediaStreamSource(stream);
```

### Step 2: Process Audio to PCM Format

Since `MediaRecorder` typically outputs WebM/Opus, you need to convert to PCM:

```javascript
// Use ScriptProcessorNode or AudioWorklet to get raw PCM data
const processor = audioContext.createScriptProcessor(4096, 1, 1);

processor.onaudioprocess = (e) => {
  // Get PCM data (Float32Array)
  const float32Data = e.inputBuffer.getChannelData(0);

  // Convert Float32 to Int16 (PCM 16-bit)
  const pcm16Data = convertFloat32ToInt16(float32Data);

  // Send to WebSocket
  websocket.send(pcm16Data.buffer);
};

// Convert Float32 samples to Int16 PCM
function convertFloat32ToInt16(float32Array) {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    // Clamp to [-1, 1] and convert to 16-bit integer
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return int16Array;
}

source.connect(processor);
processor.connect(audioContext.destination);
```

### Step 3: Connect to Backend WebSocket

```javascript
const websocket = new WebSocket('ws://localhost:8000/ws/transcribe');

websocket.onopen = () => {
  console.log('Connected to transcription service');
};

websocket.onmessage = (event) => {
  const data = JSON.parse(event.data);

  if (data.type === 'connection') {
    console.log('Transcription ready:', data.transcription_ready);
  }

  if (data.type === 'transcription') {
    if (data.transcript_type === 'partial') {
      // Update UI with partial transcript (real-time)
      updatePartialTranscript(data.text);
    } else if (data.transcript_type === 'final') {
      // Commit final transcript with word timestamps
      addFinalTranscript(data.text, data.words);
    }
  }
};

// Send audio chunks
function sendAudioChunk(pcm16Buffer) {
  if (websocket.readyState === WebSocket.OPEN) {
    websocket.send(pcm16Buffer);
  }
}
```

---

## Alternative: Using AudioWorklet (Modern Approach)

For better performance and less audio glitches, use AudioWorklet:

### 1. Create Audio Worklet Processor

```javascript
// audio-processor.worklet.js
class AudioProcessor extends AudioWorkletProcessor {
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input.length > 0) {
      const channelData = input[0]; // Float32Array

      // Convert to Int16 PCM
      const pcm16 = new Int16Array(channelData.length);
      for (let i = 0; i < channelData.length; i++) {
        const s = Math.max(-1, Math.min(1, channelData[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      // Send to main thread
      this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
    }

    return true; // Keep processor alive
  }
}

registerProcessor('audio-processor', AudioProcessor);
```

### 2. Use Worklet in Main Thread

```javascript
const audioContext = new AudioContext({ sampleRate: 16000 });

// Load worklet
await audioContext.audioWorklet.addModule('audio-processor.worklet.js');

// Create worklet node
const workletNode = new AudioWorkletNode(audioContext, 'audio-processor');

// Handle processed audio
workletNode.port.onmessage = (event) => {
  const pcm16Buffer = event.data;
  websocket.send(pcm16Buffer);
};

// Connect audio source
const source = audioContext.createMediaStreamSource(stream);
source.connect(workletNode);
```

---

## Data Flow

```
Microphone
    ↓
MediaStream (browser)
    ↓
AudioContext (16kHz)
    ↓
ScriptProcessor / AudioWorklet
    ↓
Float32Array (raw audio)
    ↓
Int16Array (PCM 16-bit conversion)
    ↓
ArrayBuffer
    ↓
WebSocket (binary frame)
    ↓
Backend (FastAPI)
    ↓
Base64 Encode
    ↓
ElevenLabs API
    ↓
Transcript (JSON)
    ↓
WebSocket (JSON frame)
    ↓
Frontend UI
```

---

## Expected Response Format

### Partial Transcript (Real-time updates)

```json
{
  "type": "transcription",
  "transcript_type": "partial",
  "text": "Hello, I think that",
  "is_final": false,
  "confidence": null,
  "words": null,
  "timestamp": "2026-03-28T20:00:00.000000"
}
```

### Final Transcript (Complete with timestamps)

```json
{
  "type": "transcription",
  "transcript_type": "final",
  "text": "Hello, I think that this is a great idea.",
  "is_final": true,
  "confidence": 1.0,
  "words": [
    {"text": "Hello", "start": 0.0, "end": 0.4},
    {"text": "I", "start": 0.5, "end": 0.6},
    {"text": "think", "start": 0.6, "end": 0.9},
    {"text": "that", "start": 0.9, "end": 1.1},
    {"text": "this", "start": 1.1, "end": 1.3},
    {"text": "is", "start": 1.3, "end": 1.5},
    {"text": "a", "start": 1.5, "end": 1.6},
    {"text": "great", "start": 1.6, "end": 1.9},
    {"text": "idea", "start": 1.9, "end": 2.2}
  ],
  "timestamp": "2026-03-28T20:00:02.200000"
}
```

---

## Chunk Size Recommendations

**Optimal chunk size:** 4096 samples (256ms @ 16kHz)

- Smaller chunks: Lower latency but more overhead
- Larger chunks: Less overhead but higher latency

```javascript
const CHUNK_SIZE = 4096; // samples
const processor = audioContext.createScriptProcessor(CHUNK_SIZE, 1, 1);
```

**Data size per chunk:**
- 4096 samples × 2 bytes (16-bit) = 8,192 bytes (~8 KB)
- Duration: 256ms @ 16kHz
- Bitrate: ~256 kbps (uncompressed)

---

## Error Handling

### Frontend Should Handle:

```javascript
websocket.onerror = (error) => {
  console.error('WebSocket error:', error);
  // Show user-friendly error message
};

websocket.onclose = (event) => {
  console.log('Connection closed:', event.code, event.reason);
  // Attempt reconnection or show disconnected state
};

// Handle transcription errors
websocket.onmessage = (event) => {
  const data = JSON.parse(event.data);

  if (data.type === 'error') {
    console.error('Transcription error:', data.message);
    // Show error to user (e.g., API key missing, rate limit)
  }
};
```

---

## Testing Frontend Integration

### Simple Test (Browser Console)

```javascript
// Test WebSocket connection
const ws = new WebSocket('ws://localhost:8000/ws/transcribe');

ws.onopen = () => console.log('Connected!');
ws.onmessage = (e) => console.log('Received:', JSON.parse(e.data));

// Send test PCM data (silence)
const testPCM = new Int16Array(4096).fill(0);
ws.send(testPCM.buffer);
```

### Verify Audio Format

```javascript
console.log('Sample Rate:', audioContext.sampleRate); // Should be 16000
console.log('Channels:', stream.getAudioTracks()[0].getSettings().channelCount); // Should be 1
```

---

## Performance Considerations

### Optimization Tips:

1. **Use AudioWorklet** instead of ScriptProcessor (deprecated)
2. **Buffer management:** Reuse typed arrays to avoid garbage collection
3. **Backpressure:** Check WebSocket bufferedAmount before sending
4. **Chunking:** Send consistent chunk sizes for predictable latency

### Monitoring:

```javascript
// Check WebSocket backpressure
if (websocket.bufferedAmount < 8192 * 5) { // Less than 5 chunks buffered
  websocket.send(audioChunk);
} else {
  console.warn('WebSocket buffer full, dropping audio chunk');
}
```

---

## Browser Compatibility

**Supported Browsers:**
- Chrome/Edge: ✅ (Full support)
- Firefox: ✅ (Full support)
- Safari: ✅ (iOS 14.5+)
- Opera: ✅

**Minimum Requirements:**
- WebSocket API
- Web Audio API
- MediaRecorder API or AudioContext
- getUserMedia()

---

## Common Issues & Solutions

### Issue: Audio sounds distorted

**Solution:** Check sample rate matches everywhere (16kHz)

### Issue: No transcription received

**Solution:** Verify PCM format (16-bit Int16, not Float32)

### Issue: High latency

**Solution:** Reduce chunk size or check network connection

### Issue: WebSocket disconnects frequently

**Solution:** Implement reconnection logic with exponential backoff

---

## Next Steps

1. Implement MediaRecorder in your frontend
2. Add audio processing to convert to PCM
3. Connect to WebSocket endpoint
4. Handle partial and final transcripts in UI
5. Add error handling and reconnection logic
6. Test with real speech input

---

## Support

For issues or questions:
- Check server logs: `backend/` directory
- Test WebSocket: `backend/test_websocket.html`
- Verify API key: `.env` file in `backend/`
