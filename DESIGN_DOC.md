# Design Document: AI Debate Helper

## 1. Introduction
The AI Debate Helper is a real-time assistance tool designed to empower debaters during live rounds. It leverages state-of-the-art AI models for transcription, argument analysis, and evidence retrieval, while maintaining a competitive environment through a chess-inspired rating system.

## 2. System Architecture

### 2.1 Transcription Engine
- **Technology**: ElevenLabs (Speech-to-Text).
- **Function**: Converts live audio feeds from the debate into structured text data.
- **Goal**: Low-latency, high-accuracy transcription to ensure the AI has the most up-to-date context.

### 2.2 Debate Intelligence (Gemini API)
- **Technology**: Google Gemini API.
- **Function**:
    - Generates real-time feedback and notes on arguments.
    - Identifies logical fallacies.
    - Suggests counter-arguments and rebuttals.
- **Context Window**: Maintains a history of the current debate round to provide contextual advice.

### 2.3 Knowledge Retrieval (RAG)
- **Technology**: Retrieval-Augmented Generation (RAG) with a Vector Database.
- **Function**: Allows the debater to query specific datasets or prepared evidence files.
- **Usage**: Quickly finds relevant facts or statistics based on the current topic being discussed.

### 2.4 Real-time Intervention Monitor
- **Process**: Every 10 seconds, the system processes the latest transcript snippet.
- **Function**:
    - Detects opportunities for a "Point of Order" (POO) or "Point of Information" (POI).
    - Alerts the user when the opponent makes a factual error or violates debate rules.

### 2.5 Vision Analysis
- **Technology**: Vision Language Models (VLM).
- **Function**: Analyzes visual cues from the opponent (body language, confidence levels) or processes visual aids/slides presented during the debate.

## 3. Tournament & Competitive Features

### 3.1 Rating System
- **Model**: Chess.com-style ELO/Glicko rating.
- **Mechanism**:
    - Users earn points by winning debates judged by the AI or human moderators.
    - Matchmaking is based on skill level to ensure fair competition.

## 4. Technical Stack
- **Frontend**: React/Next.js for a real-time dashboard.
- **Backend**: Python (FastAPI/Flask) for handling AI integrations and RAG pipelines.
- **Database**: 
    - PostgreSQL for user data and ratings.
    - Pinecone/ChromaDB for vector storage (RAG).
- **Audio Stream**: WebSockets for streaming audio to the transcription service.

## 5. User Workflow
1. **Setup**: User enters a debate room and starts the audio feed.
2. **Active Debate**:
    - Transcription flows in real-time.
    - Gemini provides constant suggestions in a "Notes" sidebar.
    - RAG fetches evidence when prompted or automatically based on keywords.
3. **Intervention**: The system flashes a "POO Alert" if it detects a rule violation.
4. **Post-Debate**: 
    - AI provides a summary of performance.
    - Rating is updated based on the outcome.

## 6. Future Enhancements
- Integration with popular debate platforms.
- Multi-language support for international tournaments.
- Advanced sentiment analysis to track the "flow" of the room.