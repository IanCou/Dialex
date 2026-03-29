import logging
from typing import Optional

import httpx
from fastapi import APIRouter
from pydantic import BaseModel

from app.api.rag import _get_collection, get_polymarket_evidence

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/lava/mcp", tags=["lava"])


# ── MCP Manifest ─────────────────────────────────────────────────────────────

@router.get("/manifest")
def lava_manifest():
    """Returns the MCP tool manifest for Lava integration."""
    return {
        "name": "DialexEvidenceSearch",
        "description": "Searches FAISS/ChromaDB and Polymarket for debate evidence, statistics, and live prediction market odds.",
        "tools": [
            {
                "name": "search_debate_evidence",
                "description": "Fetches statistics, facts, and live market odds for a debate topic.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "The topic or claim to search for evidence on",
                        }
                    },
                    "required": ["query"],
                },
            }
        ],
    }


# ── MCP Execute ──────────────────────────────────────────────────────────────

class ToolCall(BaseModel):
    tool_name: str
    parameters: dict


@router.post("/execute")
async def execute_lava_tool(call: ToolCall):
    """Executes an MCP tool call from Lava's LLM."""
    if call.tool_name == "search_debate_evidence":
        query = call.parameters.get("query", "")
        results = []

        # 1. ChromaDB vector search
        try:
            collection = _get_collection()
            if collection.count() > 0:
                chroma_results = collection.query(
                    query_texts=[query], n_results=3
                )
                if chroma_results and chroma_results["documents"]:
                    for doc in chroma_results["documents"][0]:
                        results.append({"source": "chromadb", "text": doc})
        except Exception as exc:
            logger.error("Lava MCP ChromaDB error: %s", exc)

        # 2. Polymarket live data
        poly = await get_polymarket_evidence(query)
        if poly:
            results.append({"source": "polymarket", "text": poly})

        return {"result": results}

    return {"error": f"Unknown tool: {call.tool_name}"}
