# Dialex Design Document

## 1. Vision

**Dialex is Chess.com for debate.** An all-in-one debate practice, competition, and ranking platform.

The app simulates classic parliamentary debate rounds (5-5-5-5-4-3 timed speeches) where the user plays either Government or Opposition against an AI opponent. The AI transcribes the user's speech, performs its own research, generates counter-arguments, and delivers opposition speeches via text-to-speech. After each round, the AI rates the user's performance on various factors and provides actionable feedback.

---

## 2. Product Roadmap

### MVP (Core AI Debate Experience)

**AI Side:**
1. Transcriber using ElevenLabs STT
2. Gemini API to analyze transcripts and generate feedback
3. Gemini API to generate opponent speeches (with parliamentary debate system prompt) fed into ElevenLabs TTS
4. Gemini routed through LangChain with RAG on parliamentary debate best-practices dataset

**Full-Stack / SWE Side:**
1. Debate round timing (5/5/5/5/4/3 structure)
2. Video/audio streaming to backend for analysis

### Post-MVP Features

**AI Side:**
5. Gemini reads transcripts every 10s during opponent speeches and raises POIs/POOs where applicable, spoken via ElevenLabs
6. Hume API for facial/emotional analysis — confidence ratings and speech delivery scoring
7. OpenCV/YOLO model fine-tuned for posture issues and visual distractions
8. AI Researcher algorithm to hunt and cite data during speeches
9. Note parser (from PNGs) to review users' handwritten notes and give feedback

**Full-Stack / SWE Side:**
3. MongoDB user schemas to track user IDs and debate skills as numeric values
4. Streaming between users for live video-style PvP competitions
5. Rank-matching algorithm to connect users of similar skill
6. Debate history, analytics, and tracking for past and current matches
7. Additional features as needed

---

## 3. System Architecture

### 3.1 Transcription Engine
- **Technology**: ElevenLabs (Speech-to-Text REST API)
- **Function**: Converts live audio from the user into structured text
- **Implementation**: Browser captures mic audio via MediaRecorder -> WebSocket to backend -> backend accumulates full audio buffer -> sends to ElevenLabs REST STT API every ~3s

### 3.2 Debate Intelligence (Gemini 2.5 Flash)
- **Technology**: Google Gemini API
- **Function**:
    - Generates real-time coaching tips (good/suggestion/warning)
    - Per-entry transcript feedback annotations
    - Identifies logical fallacies and suggests counter-arguments
- **Context Window**: Full transcript + topic + side sent to Gemini for contextual analysis

### 3.3 AI Opponent Speech Generation
- **Technology**: Gemini 2.5 Flash + ElevenLabs TTS
- **Function**: Generates full opposition speeches tailored by round type (opening/rebuttal/closing) and difficulty level (easy/medium/hard/expert)
- **TTS**: ElevenLabs `eleven_turbo_v2_5` model with "Rachel" voice

### 3.4 Knowledge Retrieval (RAG with ChromaDB)
- **Technology**: Retrieval-Augmented Generation with ChromaDB vector store
- **Function**: Semantic search for evidence, statistics, and debate technique references
- **Seeded Data**: AI regulation, UBI, social media, nuclear energy, crypto, space exploration, debate techniques, parliamentary procedure

### 3.5 Real-time Intervention Monitor
- **Process**: Every 10 seconds, processes the latest transcript snippet
- **Function**:
    - Detects opportunities for Point of Order (POO) or Point of Information (POI)
    - Alerts when the opponent makes factual errors or violates rules
- **UI**: Animated alert banner (POO = red, POI = amber)

### 3.6 Prosody & Emotion Analysis (Hume AI)
- **Technology**: Hume AI streaming WebSocket API
- **Function**: Real-time WPM calculation and emotion analysis (Confidence, Conviction, Calmness, Engagement)
- **Implementation**: Records fresh 4s audio clips every 5s, converts webm -> wav via ffmpeg, sends to Hume

### 3.7 Vision Analysis
- **Technology**: Webcam capture at 5fps -> WebSocket to backend
- **Function**: Gesture, eye contact, and posture scoring during debate
- **Future**: OpenCV/YOLO model for posture issue detection

---

## 4. Tournament & Competitive Features

### 4.1 Rating System
- **Model**: Chess.com-style ELO/Glicko rating
- **Mechanism**:
    - Users earn points by winning debates judged by AI or human moderators
    - Matchmaking based on skill level

### 4.2 PvP Debate
- Live video streaming between matched users
- Rank-based matchmaking algorithm

### 4.3 Analytics & History
- Debate history with per-match breakdowns
- Skill tracking over time (numeric values per debate dimension)
- Leaderboard and profile pages

---

## 5. Technical Stack

- **Frontend**: Next.js / React with shadcn/ui components
- **Backend**: Python 3.9 / FastAPI
- **Database**: MongoDB (planned) for user data; ChromaDB for vector storage (RAG)
- **Audio/Video**: WebSockets for streaming audio and video to backend
- **AI APIs**: ElevenLabs (STT + TTS), Google Gemini 2.5 Flash, Hume AI (prosody)
- **System Dependency**: ffmpeg (webm -> wav conversion for Hume)

---

## 6. Debate Round Structure

| Round | Speaker | Duration |
|-------|---------|----------|
| Opening | User | 5:00 |
| AI Opening | AI | Auto |
| Rebuttal | User | 5:00 |
| AI Rebuttal | AI | Auto |
| Closing | User | 4:00 |
| AI Closing | AI | 3:00 |

*Target format: 5/5/5/5/4/3 parliamentary style*

---

## 7. User Workflow

1. **Setup**: Select topic, side (Gov/Opp), difficulty level
2. **Active Debate**:
    - Transcription flows in real-time
    - Gemini provides coaching tips in sidebar
    - RAG fetches evidence automatically
    - Hume tracks WPM and emotions
    - Webcam captures posture/gesture data
3. **Intervention**: System raises POO/POI alerts during opponent's speeches
4. **AI Turns**: Gemini generates speech -> added to transcript -> played via TTS
5. **Post-Debate**:
    - AI summary of performance
    - Analytics dashboard (WPM, emotions, posture, argument quality)
    - Rating updated

---

## 8. Future Enhancements

- User authentication and accounts
- MongoDB integration for persistent user data
- PvP live debate with video streaming
- Multi-language support
- Integration with debate tournament platforms
- Note parser for handwritten debate prep
- Advanced AI researcher for auto-citing sources