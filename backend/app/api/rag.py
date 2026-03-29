import logging
from typing import List, Optional

import chromadb
from chromadb.config import Settings as ChromaSettings
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/rag", tags=["rag"])

# ── ChromaDB setup ───────────────────────────────────────────────────────────

_client: Optional[chromadb.ClientAPI] = None


def _get_chroma():
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=settings.CHROMA_PERSIST_DIR)
    return _client


def _get_collection(name: str = "debate_evidence"):
    return _get_chroma().get_or_create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"},
    )


# ── Schemas ──────────────────────────────────────────────────────────────────

class QueryRequest(BaseModel):
    query: str
    topic: Optional[str] = None
    n_results: int = 5


class EvidenceResult(BaseModel):
    text: str
    source: Optional[str] = None
    relevance: Optional[float] = None


class QueryResponse(BaseModel):
    results: List[EvidenceResult]


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/query", response_model=QueryResponse)
async def query_evidence(req: QueryRequest):
    """
    Query the vector database for debate evidence relevant to the query.
    """
    collection = _get_collection()

    if collection.count() == 0:
        return QueryResponse(results=[])

    query_text = req.query
    if req.topic:
        query_text = f"{req.topic}: {req.query}"

    try:
        results = collection.query(
            query_texts=[query_text],
            n_results=min(req.n_results, 20),
        )
    except Exception as exc:
        logger.error("ChromaDB query error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))

    evidence = []
    if results and results["documents"]:
        for i, doc in enumerate(results["documents"][0]):
            meta = (results["metadatas"][0][i] if results["metadatas"] else {}) or {}
            dist = results["distances"][0][i] if results["distances"] else None
            evidence.append(
                EvidenceResult(
                    text=doc,
                    source=meta.get("source"),
                    relevance=round(1 - dist, 3) if dist is not None else None,
                )
            )

    return QueryResponse(results=evidence)


@router.get("/stats")
async def rag_stats():
    """Return basic stats about the evidence collection."""
    collection = _get_collection()
    return {"total_documents": collection.count()}
