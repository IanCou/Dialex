import asyncio
import json
import logging
import math
import random
import uuid
from datetime import datetime
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.models.user import User
from app.core.config import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/live", tags=["live"])

# ── Config ──────────────────────────────────────────────────────────────────

ELO_RANGE = 200
ELO_EXPAND_INTERVAL = 10  # seconds before range expands
ELO_EXPAND_STEP = 50
MAX_ELO_RANGE = 500
K_FACTOR = 32

DEBATE_TOPICS = [
    "Remote work should become the default for office jobs",
    "Social media platforms should be held liable for user content",
    "Nuclear energy is essential for fighting climate change",
    "Voting should be mandatory in democratic countries",
    "Genetic engineering of humans should be permitted",
]

ROUND_STRUCTURE = [
    {"round_index": 0, "round_name": "Opening",  "round_key": "opening",  "speaker_role": "player1", "duration_seconds": 180},
    {"round_index": 1, "round_name": "Opening",  "round_key": "opening",  "speaker_role": "player2", "duration_seconds": 180},
    {"round_index": 2, "round_name": "Rebuttal", "round_key": "rebuttal", "speaker_role": "player1", "duration_seconds": 120},
    {"round_index": 3, "round_name": "Rebuttal", "round_key": "rebuttal", "speaker_role": "player2", "duration_seconds": 120},
    {"round_index": 4, "round_name": "Closing",  "round_key": "closing",  "speaker_role": "player1", "duration_seconds": 60},
    {"round_index": 5, "round_name": "Closing",  "round_key": "closing",  "speaker_role": "player2", "duration_seconds": 60},
]


# ── Data Structures ─────────────────────────────────────────────────────────

class QueueEntry:
    def __init__(self, ws: WebSocket, user_id: str, user_email: str,
                 user_name: str, user_elo: int, mode: str):
        self.ws = ws
        self.user_id = user_id
        self.user_email = user_email
        self.user_name = user_name
        self.user_elo = user_elo
        self.mode = mode  # "ranked" | "casual"
        self.joined_at = asyncio.get_event_loop().time()


class RoomPlayer:
    def __init__(self, ws: WebSocket, user_id: str, user_email: str,
                 user_name: str, user_elo: int, side: str, role: str):
        self.ws = ws
        self.user_id = user_id
        self.user_email = user_email
        self.user_name = user_name
        self.user_elo = user_elo
        self.side = side      # "for" | "against"
        self.role = role      # "player1" | "player2"
        self.transcript_entries: List[dict] = []
        self.total_score = 0
        self.round_scores: List[int] = []
        self.accepted = False
        self.connected = True


class Room:
    def __init__(self, room_id: str, player1: RoomPlayer, player2: RoomPlayer,
                 topic: str, mode: str):
        self.room_id = room_id
        self.player1 = player1
        self.player2 = player2
        self.topic = topic
        self.mode = mode
        self.current_round_index = -1
        self.rounds = [dict(r) for r in ROUND_STRUCTURE]
        self.round_timer_task: Optional[asyncio.Task] = None
        self.started = False
        self.finished = False

    def get_player(self, role: str) -> RoomPlayer:
        return self.player1 if role == "player1" else self.player2

    def get_opponent(self, user_id: str) -> RoomPlayer:
        return self.player2 if self.player1.user_id == user_id else self.player1

    def get_self(self, user_id: str) -> RoomPlayer:
        return self.player1 if self.player1.user_id == user_id else self.player2


# ── Global State ────────────────────────────────────────────────────────────

matchmaking_queue: List[QueueEntry] = []
active_rooms: Dict[str, Room] = {}
player_room_map: Dict[str, str] = {}  # user_id -> room_id


# ── Helpers ─────────────────────────────────────────────────────────────────

async def send_to_player(player: RoomPlayer, message: dict):
    try:
        if player.connected:
            await player.ws.send_text(json.dumps(message))
    except Exception:
        player.connected = False


async def send_to_room(room: Room, msg_p1: dict, msg_p2: dict):
    await asyncio.gather(
        send_to_player(room.player1, msg_p1),
        send_to_player(room.player2, msg_p2),
    )


async def send_same_to_room(room: Room, message: dict):
    await send_to_room(room, message, message)


def _strip_json_fences(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1]
        if raw.endswith("```"):
            raw = raw[: raw.rfind("```")]
        raw = raw.strip()
    start = raw.find("{")
    if start == -1:
        return raw
    depth = 0
    in_string = False
    escape = False
    for i in range(start, len(raw)):
        c = raw[i]
        if escape:
            escape = False
            continue
        if c == "\\" and in_string:
            escape = True
            continue
        if c == '"' and not escape:
            in_string = not in_string
            continue
        if in_string:
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return raw[start : i + 1]
    return raw[start:]


# ── Scoring ─────────────────────────────────────────────────────────────────

SCORING_CRITERIA = [
    "reasoning",       # Logical structure and argument quality
    "evidence",        # Use of evidence, examples, data
    "rhetoric",        # Persuasiveness, clarity, delivery
    "relevance",       # Staying on-topic and addressing the round's purpose
    "engagement",      # Engaging with opponent's points (rebuttals, counters)
]

# Fallback when Gemini is unavailable or fails
def _default_scorecard():
    return {
        "criteria": {c: {"score": 10, "note": ""} for c in SCORING_CRITERIA},
        "total": 50,
        "summary": "",
    }


async def score_round_with_gemini(
    topic: str, p1_side: str, p1_text: str, p2_text: str,
    round_key: str, prior_transcript: str = "",
) -> Tuple[dict, dict]:
    """
    Score both players via Gemini with per-criterion breakdown.

    Returns (p1_scorecard, p2_scorecard) where each scorecard is:
    {
        "criteria": {
            "reasoning":  {"score": 0-20, "note": "..."},
            "evidence":   {"score": 0-20, "note": "..."},
            "rhetoric":   {"score": 0-20, "note": "..."},
            "relevance":  {"score": 0-20, "note": "..."},
            "engagement": {"score": 0-20, "note": "..."},
        },
        "total": 0-100,
        "summary": "1-sentence overall note",
    }
    """
    if not settings.GEMINI_API_KEY:
        return (_default_scorecard(), _default_scorecard())

    from google import genai

    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    p2_side = "AGAINST" if p1_side == "for" else "FOR"

    context_block = ""
    if prior_transcript:
        context_block = f"""Prior rounds transcript (for context — do NOT score this, only use it to evaluate engagement with earlier points):
{prior_transcript}

---
"""

    prompt = f"""You are an expert debate adjudicator producing judges' notes for a PvP debate.

Topic: "{topic}"
Phase being scored: {round_key}

{context_block}Player 1 (arguing {p1_side.upper()}) — {round_key} speech:
{p1_text if p1_text else "[No speech provided]"}

Player 2 (arguing {p2_side}) — {round_key} speech:
{p2_text if p2_text else "[No speech provided]"}

Score EACH player on these 5 criteria (0-20 points each, 100 total):

1. **reasoning** — Logical structure, coherence, and argument quality.
2. **evidence** — Use of evidence, examples, statistics, or analogies.
3. **rhetoric** — Persuasiveness, clarity, and rhetorical effectiveness.
4. **relevance** — Staying on-topic and fulfilling the purpose of this {round_key} round.
5. **engagement** — Engaging with the opponent's specific points, counter-arguments, rebuttals.

For each criterion provide:
- "score": integer 0-20
- "note": 1 concise sentence explaining the score

Also provide:
- "total": sum of the 5 scores (0-100)
- "summary": 1 sentence overall judge's note for that player

Return ONLY a JSON object with this exact structure (no markdown fences):
{{
  "player1": {{
    "criteria": {{
      "reasoning":  {{"score": <int>, "note": "<str>"}},
      "evidence":   {{"score": <int>, "note": "<str>"}},
      "rhetoric":   {{"score": <int>, "note": "<str>"}},
      "relevance":  {{"score": <int>, "note": "<str>"}},
      "engagement": {{"score": <int>, "note": "<str>"}}
    }},
    "total": <int>,
    "summary": "<str>"
  }},
  "player2": {{
    "criteria": {{
      "reasoning":  {{"score": <int>, "note": "<str>"}},
      "evidence":   {{"score": <int>, "note": "<str>"}},
      "rhetoric":   {{"score": <int>, "note": "<str>"}},
      "relevance":  {{"score": <int>, "note": "<str>"}},
      "engagement": {{"score": <int>, "note": "<str>"}}
    }},
    "total": <int>,
    "summary": "<str>"
  }}
}}"""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash", contents=prompt
        )
        raw = _strip_json_fences(response.text)
        data = json.loads(raw)

        scorecards = []
        for key in ["player1", "player2"]:
            p = data.get(key, {})
            criteria = {}
            raw_total = 0
            for c in SCORING_CRITERIA:
                entry = p.get("criteria", {}).get(c, {})
                s = max(0, min(20, int(entry.get("score", 10))))
                raw_total += s
                criteria[c] = {"score": s, "note": str(entry.get("note", ""))}
            # Use our computed sum, not the LLM's (guards against math errors)
            scorecards.append({
                "criteria": criteria,
                "total": raw_total,
                "summary": str(p.get("summary", "")),
            })

        return (scorecards[0], scorecards[1])
    except Exception as exc:
        logger.error("Gemini round scoring failed: %s", exc)
        return (_default_scorecard(), _default_scorecard())


def calculate_pvp_elo(
    winner_elo: int, loser_elo: int, is_draw: bool = False
) -> Tuple[int, int]:
    """Standard ELO for PvP. Returns (winner_change, loser_change)."""
    expected_winner = 1 / (1 + math.pow(10, (loser_elo - winner_elo) / 400))
    expected_loser = 1 - expected_winner

    if is_draw:
        winner_change = round(K_FACTOR * (0.5 - expected_winner))
        loser_change = round(K_FACTOR * (0.5 - expected_loser))
    else:
        winner_change = round(K_FACTOR * (1.0 - expected_winner))
        loser_change = round(K_FACTOR * (0.0 - expected_loser))

    return winner_change, loser_change


# ── Matchmaking ─────────────────────────────────────────────────────────────

async def try_match() -> Optional[Tuple[QueueEntry, QueueEntry]]:
    if len(matchmaking_queue) < 2:
        return None

    now = asyncio.get_event_loop().time()

    for i in range(len(matchmaking_queue)):
        for j in range(i + 1, len(matchmaking_queue)):
            p1 = matchmaking_queue[i]
            p2 = matchmaking_queue[j]

            if p1.mode != p2.mode:
                continue

            max_wait = max(now - p1.joined_at, now - p2.joined_at)
            expansions = int(max_wait / ELO_EXPAND_INTERVAL)
            dynamic_range = min(ELO_RANGE + expansions * ELO_EXPAND_STEP, MAX_ELO_RANGE)

            if abs(p1.user_elo - p2.user_elo) <= dynamic_range:
                matchmaking_queue.remove(p1)
                matchmaking_queue.remove(p2)
                return (p1, p2)

    return None


async def create_match(p1: QueueEntry, p2: QueueEntry):
    room_id = str(uuid.uuid4())
    topic = random.choice(DEBATE_TOPICS)

    # Randomly assign sides; "for" side is always player1 (speaks first)
    if random.random() > 0.5:
        rp1 = RoomPlayer(p1.ws, p1.user_id, p1.user_email, p1.user_name, p1.user_elo, "for", "player1")
        rp2 = RoomPlayer(p2.ws, p2.user_id, p2.user_email, p2.user_name, p2.user_elo, "against", "player2")
    else:
        rp1 = RoomPlayer(p2.ws, p2.user_id, p2.user_email, p2.user_name, p2.user_elo, "for", "player1")
        rp2 = RoomPlayer(p1.ws, p1.user_id, p1.user_email, p1.user_name, p1.user_elo, "against", "player2")

    room = Room(room_id, rp1, rp2, topic, p1.mode)
    active_rooms[room_id] = room
    player_room_map[rp1.user_id] = room_id
    player_room_map[rp2.user_id] = room_id

    for player in [rp1, rp2]:
        opponent = room.get_opponent(player.user_id)
        await send_to_player(player, {
            "type": "match_found",
            "room_id": room_id,
            "opponent": {
                "id": opponent.user_id,
                "name": opponent.user_name,
                "elo": opponent.user_elo,
            },
            "topic": topic,
            "your_side": player.side,
        })


async def matchmaking_loop():
    """Background task: periodically try to match queued players."""
    while True:
        try:
            if len(matchmaking_queue) >= 2:
                match = await try_match()
                if match:
                    await create_match(*match)
        except Exception as exc:
            logger.error("Matchmaking loop error: %s", exc)
        await asyncio.sleep(2)


# ── Debate Lifecycle ────────────────────────────────────────────────────────

async def start_debate(room: Room):
    room.started = True

    base_rounds = room.rounds

    await send_to_room(
        room,
        {
            "type": "debate_start",
            "room_id": room.room_id,
            "topic": room.topic,
            "your_side": room.player1.side,
            "rounds": base_rounds,
            "first_speaker": "player1",
        },
        {
            "type": "debate_start",
            "room_id": room.room_id,
            "topic": room.topic,
            "your_side": room.player2.side,
            "rounds": base_rounds,
            "first_speaker": "player1",
        },
    )

    await asyncio.sleep(3)
    await start_round(room, 0)


async def start_round(room: Room, round_index: int):
    if room.finished:
        return

    room.current_round_index = round_index
    round_info = room.rounds[round_index]
    speaker_role = round_info["speaker_role"]
    speaker = room.get_player(speaker_role)

    for player in [room.player1, room.player2]:
        is_their_turn = player.role == speaker_role
        await send_to_player(player, {
            "type": "round_start",
            "round_index": round_index,
            "round_name": round_info["round_name"],
            "round_key": round_info["round_key"],
            "speaker_role": speaker_role,
            "speaker_name": speaker.user_name,
            "duration_seconds": round_info["duration_seconds"],
            "is_your_turn": is_their_turn,
        })

    room.round_timer_task = asyncio.create_task(
        round_timer(room, round_index, round_info["duration_seconds"])
    )


async def round_timer(room: Room, round_index: int, duration: int):
    await asyncio.sleep(duration)
    if room.finished or room.current_round_index != round_index:
        return
    await end_round(room, round_index)


async def end_round(room: Room, round_index: int):
    if room.finished:
        return

    if room.round_timer_task and not room.round_timer_task.done():
        room.round_timer_task.cancel()

    await send_same_to_room(room, {"type": "round_end", "round_index": round_index})

    # Score after each pair of rounds (1, 3, 5) — both sides of a phase
    if round_index % 2 == 1:
        prev_round = room.rounds[round_index - 1]
        curr_round = room.rounds[round_index]

        prev_speaker = room.get_player(prev_round["speaker_role"])
        curr_speaker = room.get_player(curr_round["speaker_role"])

        prev_text = " ".join(
            e["text"] for e in prev_speaker.transcript_entries
            if e.get("round_index") == round_index - 1 and e.get("is_final")
        )
        curr_text = " ".join(
            e["text"] for e in curr_speaker.transcript_entries
            if e.get("round_index") == round_index and e.get("is_final")
        )

        # Determine which text belongs to player1 vs player2
        if prev_round["speaker_role"] == "player1":
            p1_text, p2_text = prev_text, curr_text
        else:
            p1_text, p2_text = curr_text, prev_text

        # Build prior transcript context for rebuttal/closing scoring
        prior_transcript = ""
        if round_index > 1:
            lines = []
            for ri in range(round_index - 1):
                r_info = room.rounds[ri]
                spk = room.get_player(r_info["speaker_role"])
                text = " ".join(
                    e["text"] for e in spk.transcript_entries
                    if e.get("round_index") == ri and e.get("is_final")
                )
                if text:
                    label = "Player 1" if spk.role == "player1" else "Player 2"
                    lines.append(f"[{label} — {r_info['round_name']}]: {text}")
            prior_transcript = "\n".join(lines)

        p1_card, p2_card = await score_round_with_gemini(
            room.topic, room.player1.side, p1_text, p2_text,
            curr_round["round_key"], prior_transcript,
        )

        # Each phase raw total is 0-100. Scale to ~33 so 3 phases sum to ~100.
        p1_phase_score = round(p1_card["total"] / 3)
        p2_phase_score = round(p2_card["total"] / 3)

        room.player1.total_score += p1_phase_score
        room.player2.total_score += p2_phase_score
        room.player1.round_scores.append(p1_phase_score)
        room.player2.round_scores.append(p2_phase_score)

        for player in [room.player1, room.player2]:
            opponent = room.get_opponent(player.user_id)
            if player.role == "player1":
                my_card, opp_card = p1_card, p2_card
                my_phase, opp_phase = p1_phase_score, p2_phase_score
            else:
                my_card, opp_card = p2_card, p1_card
                my_phase, opp_phase = p2_phase_score, p1_phase_score
            await send_to_player(player, {
                "type": "score_update",
                "your_score": player.total_score,
                "opponent_score": opponent.total_score,
                "phase": curr_round["round_key"],
                "your_phase_score": my_phase,
                "opponent_phase_score": opp_phase,
                "judges_notes": {
                    "your_scorecard": my_card,
                    "opponent_scorecard": opp_card,
                },
            })

    # Advance or finish
    if round_index + 1 < len(room.rounds):
        await asyncio.sleep(2)
        await start_round(room, round_index + 1)
    else:
        await finish_debate(room)


async def finish_debate(room: Room):
    room.finished = True

    p1 = room.player1
    p2 = room.player2

    if p1.total_score > p2.total_score:
        p1_result, p2_result = "win", "loss"
        is_draw = False
    elif p2.total_score > p1.total_score:
        p1_result, p2_result = "loss", "win"
        is_draw = False
    else:
        p1_result = p2_result = "draw"
        is_draw = True

    p1_elo_change = p2_elo_change = 0
    if room.mode == "ranked":
        if is_draw:
            p1_elo_change, p2_elo_change = calculate_pvp_elo(
                p1.user_elo, p2.user_elo, is_draw=True
            )
        elif p1_result == "win":
            p1_elo_change, p2_elo_change = calculate_pvp_elo(p1.user_elo, p2.user_elo)
        else:
            p2_elo_change, p1_elo_change = calculate_pvp_elo(p2.user_elo, p1.user_elo)

    debate_id = str(uuid.uuid4())

    # Send results to players immediately so ELO updates appear instantly
    for player, result, elo_change in [
        (p1, p1_result, p1_elo_change),
        (p2, p2_result, p2_elo_change),
    ]:
        opponent = room.get_opponent(player.user_id)
        await send_to_player(player, {
            "type": "debate_end",
            "debate_id": debate_id,
            "result": result,
            "your_final_score": player.total_score,
            "opponent_final_score": opponent.total_score,
            "elo_before": player.user_elo,
            "elo_after": max(0, player.user_elo + elo_change),
            "elo_change": elo_change,
            "mode": room.mode,
        })

    # Persist to database in the background (non-blocking)
    async def _save_history():
        for player, result, elo_change, opponent in [
            (p1, p1_result, p1_elo_change, p2),
            (p2, p2_result, p2_elo_change, p1),
        ]:
            try:
                user = await User.find_by_id(player.user_id)
                if not user:
                    user = await User.find_one(email=player.user_email)
                if user:
                    elo_before = user.elo
                    if room.mode == "ranked":
                        user.elo = max(0, user.elo + elo_change)
                        if result == "win":
                            user.wins += 1
                        elif result == "loss":
                            user.losses += 1

                    history_entry = {
                        "id": debate_id,
                        "topic": room.topic,
                        "side": player.side,
                        "difficulty": "pvp",
                        "opponent": opponent.user_name,
                        "opponent_elo": opponent.user_elo,
                        "score": player.total_score,
                        "opponent_score": opponent.total_score,
                        "elo_before": elo_before,
                        "elo_after": user.elo,
                        "elo_change": elo_change,
                        "result": result,
                        "mode": room.mode,
                        "duration_seconds": sum(
                            r["duration_seconds"] for r in room.rounds
                        ),
                        "date": datetime.utcnow().isoformat(),
                        "type": "pvp",
                    }
                    user.debate_history.insert(0, history_entry)
                    await user.save()
            except Exception as exc:
                logger.error("Failed to save PvP history for %s: %s", player.user_email, exc)

    asyncio.create_task(_save_history())

    # Cleanup
    for uid in [p1.user_id, p2.user_id]:
        player_room_map.pop(uid, None)
    active_rooms.pop(room.room_id, None)


async def handle_disconnect(user_id: str):
    """Handle a player disconnecting mid-match."""
    room_id = player_room_map.get(user_id)
    if not room_id:
        return
    room = active_rooms.get(room_id)
    if not room or room.finished:
        return

    room.finished = True
    if room.round_timer_task and not room.round_timer_task.done():
        room.round_timer_task.cancel()

    opponent = room.get_opponent(user_id)
    forfeit_elo_change = round(K_FACTOR * 0.5) if room.mode == "ranked" else 0

    # Save forfeit result
    try:
        opp_user = await User.find_by_id(opponent.user_id)
        if not opp_user:
            opp_user = await User.find_one(email=opponent.user_email)
        if opp_user and room.mode == "ranked":
            opp_user.elo = max(0, opp_user.elo + forfeit_elo_change)
            opp_user.wins += 1
            await opp_user.save()
    except Exception as exc:
        logger.error("Failed to save forfeit win for %s: %s", opponent.user_email, exc)

    await send_to_player(opponent, {
        "type": "opponent_disconnected",
        "result": "win",
        "elo_change": forfeit_elo_change,
    })

    for uid in [room.player1.user_id, room.player2.user_id]:
        player_room_map.pop(uid, None)
    active_rooms.pop(room.room_id, None)


# ── WebSocket Endpoint ──────────────────────────────────────────────────────

@router.websocket("/ws")
async def live_arena_ws(websocket: WebSocket):
    await websocket.accept()

    current_queue_entry: Optional[QueueEntry] = None
    current_user_id: Optional[str] = None

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_text(
                    json.dumps({"type": "error", "message": "Invalid JSON"})
                )
                continue

            msg_type = msg.get("type")

            # ── JOIN QUEUE ──
            if msg_type == "join_queue":
                user_id = msg["user_id"]
                current_user_id = user_id

                # Remove any existing entry for this user
                matchmaking_queue[:] = [
                    e for e in matchmaking_queue if e.user_id != user_id
                ]

                entry = QueueEntry(
                    ws=websocket,
                    user_id=user_id,
                    user_email=msg["user_email"],
                    user_name=msg["user_name"],
                    user_elo=msg["user_elo"],
                    mode=msg.get("mode", "ranked"),
                )
                matchmaking_queue.append(entry)
                current_queue_entry = entry

                matchmaking_queue.sort(key=lambda e: e.user_elo)

                await websocket.send_text(json.dumps({
                    "type": "queue_joined",
                    "queue_position": len(matchmaking_queue),
                    "elo_range": [entry.user_elo - ELO_RANGE, entry.user_elo + ELO_RANGE],
                }))

                # Try immediate match
                match = await try_match()
                if match:
                    await create_match(*match)

            # ── LEAVE QUEUE ──
            elif msg_type == "leave_queue":
                if current_queue_entry and current_queue_entry in matchmaking_queue:
                    matchmaking_queue.remove(current_queue_entry)
                current_queue_entry = None

            # ── ACCEPT MATCH ──
            elif msg_type == "accept_match":
                if current_user_id and current_user_id in player_room_map:
                    room = active_rooms.get(player_room_map[current_user_id])
                    if room and not room.started:
                        player = room.get_self(current_user_id)
                        player.accepted = True
                        if room.player1.accepted and room.player2.accepted:
                            asyncio.create_task(start_debate(room))

            # ── DECLINE MATCH ──
            elif msg_type == "decline_match":
                if current_user_id and current_user_id in player_room_map:
                    room_id = player_room_map.pop(current_user_id, None)
                    if room_id:
                        room = active_rooms.get(room_id)
                        if room:
                            opponent = room.get_opponent(current_user_id)
                            await send_to_player(
                                opponent, {"type": "match_declined"}
                            )
                            player_room_map.pop(opponent.user_id, None)
                            active_rooms.pop(room_id, None)

            # ── TRANSCRIPT UPDATE ──
            elif msg_type == "transcript_update":
                if current_user_id and current_user_id in player_room_map:
                    room = active_rooms.get(player_room_map[current_user_id])
                    if room and room.started and not room.finished:
                        player = room.get_self(current_user_id)
                        opponent = room.get_opponent(current_user_id)

                        current_round = room.rounds[room.current_round_index]
                        if player.role == current_round["speaker_role"]:
                            entry = {
                                "text": msg["text"],
                                "is_final": msg.get("is_final", False),
                                "timestamp": msg.get("timestamp", 0),
                                "round_index": room.current_round_index,
                            }
                            if msg.get("is_final"):
                                player.transcript_entries.append(entry)

                            await send_to_player(opponent, {
                                "type": "opponent_transcript",
                                "text": msg["text"],
                                "is_final": msg.get("is_final", False),
                                "timestamp": msg.get("timestamp", 0),
                            })

            # ── YIELD TURN ──
            elif msg_type == "yield_turn":
                if current_user_id and current_user_id in player_room_map:
                    room = active_rooms.get(player_room_map[current_user_id])
                    if room and room.started and not room.finished:
                        player = room.get_self(current_user_id)
                        current_round = room.rounds[room.current_round_index]
                        # Only the active speaker can yield
                        if player.role == current_round["speaker_role"]:
                            await end_round(room, room.current_round_index)

            # ── FORFEIT ──
            elif msg_type == "forfeit":
                if current_user_id:
                    await handle_disconnect(current_user_id)

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.error("Live arena WS error: %s", exc)
    finally:
        # Cleanup on disconnect
        if current_queue_entry and current_queue_entry in matchmaking_queue:
            matchmaking_queue.remove(current_queue_entry)
        if current_user_id:
            await handle_disconnect(current_user_id)
