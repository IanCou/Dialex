import logging
from typing import List, Optional

import httpx
import chromadb
from chromadb.config import Settings as ChromaSettings
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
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


# ── Polymarket Integration ───────────────────────────────────────────────────

async def get_polymarket_evidence(query: str) -> Optional[str]:
    """Hits Polymarket Gamma API to find relevant prediction markets."""
    try:
        url = "https://gamma-api.polymarket.com/events"
        params = {"active": "true", "closed": "false", "limit": "3", "query": query}
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.get(url, params=params)
            if res.status_code != 200:
                return None
            data = res.json()
            if not data or len(data) == 0:
                return None

            parts = []
            for market in data[:2]:  # Top 2 markets
                title = market.get("title", "Unknown")
                tokens = market.get("tokens", [])
                if tokens and len(tokens) > 0:
                    yes_price = tokens[0].get("price", "N/A")
                    parts.append(
                        f"'{title}' — YES price: {yes_price} (i.e. {float(yes_price)*100:.0f}% implied probability)"
                        if yes_price != "N/A"
                        else f"'{title}'"
                    )
                else:
                    parts.append(f"'{title}'")

            if parts:
                return "Live Prediction Market Data (Polymarket): " + " | ".join(parts)
    except Exception as exc:
        logger.debug("Polymarket fetch failed (non-critical): %s", exc)
    return None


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


class IngestRequest(BaseModel):
    texts: List[str]
    source: str = "manual"


class IngestResponse(BaseModel):
    count: int


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/query", response_model=QueryResponse)
async def query_evidence(req: QueryRequest):
    """
    Query the vector database for debate evidence relevant to the query.
    Also fetches live prediction market data from Polymarket.
    """
    collection = _get_collection()

    evidence = []

    # 1. Standard ChromaDB search
    if collection.count() > 0:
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

    # 2. Polymarket — live prediction market data
    poly_evidence = await get_polymarket_evidence(req.query)
    if poly_evidence:
        evidence.append(
            EvidenceResult(text=poly_evidence, source="polymarket", relevance=None)
        )

    return QueryResponse(results=evidence)



@router.post("/ingest", response_model=IngestResponse)
async def ingest_evidence(req: IngestRequest):
    """
    Add text evidence to the vector database.
    """
    if not req.texts:
        raise HTTPException(status_code=400, detail="No texts provided")

    collection = _get_collection()
    existing = collection.count()

    ids = [f"doc_{existing + i}" for i in range(len(req.texts))]
    metadatas = [{"source": req.source} for _ in req.texts]

    try:
        collection.add(documents=req.texts, ids=ids, metadatas=metadatas)
    except Exception as exc:
        logger.error("ChromaDB ingest error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))

    return IngestResponse(count=len(req.texts))


@router.post("/upload")
async def upload_file(file: UploadFile = File(...), source: str = Form("upload")):
    """
    Upload a text file and ingest its contents, split by paragraphs.
    """
    content = await file.read()
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 text")

    # Split into paragraphs (double newline) and filter blanks
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    if not paragraphs:
        raise HTTPException(status_code=400, detail="File is empty")

    collection = _get_collection()
    existing = collection.count()
    ids = [f"doc_{existing + i}" for i in range(len(paragraphs))]
    metadatas = [{"source": source or file.filename} for _ in paragraphs]

    collection.add(documents=paragraphs, ids=ids, metadatas=metadatas)

    return {"count": len(paragraphs), "filename": file.filename}


@router.get("/stats")
async def rag_stats():
    """Return basic stats about the evidence collection."""
    collection = _get_collection()
    return {"total_documents": collection.count()}


@router.post("/seed")
async def seed_default_evidence():
    """
    Seed the database with common debate evidence and statistics.
    Useful for demos.
    """
    evidence = [
        "According to the World Economic Forum (2024), AI could displace 85 million jobs by 2025 but create 97 million new ones, resulting in a net gain of 12 million jobs globally.",
        "The European Union's AI Act (2024) is the world's first comprehensive AI regulation framework, establishing risk-based categories for AI systems with penalties up to 7% of global revenue.",
        "A Stanford HAI study found that 67% of AI researchers believe AI safety research is critically underfunded relative to capability research.",
        "Universal Basic Income trials in Finland (2017-2018) showed participants had better wellbeing and life satisfaction, but no significant difference in employment rates compared to the control group.",
        "The Stockton Economic Empowerment Demonstration (SEED) provided $500/month to 125 residents. Full-time employment among recipients increased from 28% to 40% over two years.",
        "Social media usage is associated with a 13% increase in depression among teenagers who spend more than 3 hours per day on platforms, according to JAMA Psychiatry (2019).",
        "MIT research shows that false news stories are 70% more likely to be retweeted than true stories, and reach 1,500 people six times faster than accurate information.",
        "NASA's budget represents approximately 0.48% of the U.S. federal budget. For every $1 invested in NASA, the U.S. economy receives an estimated $7-14 in return through technological spinoffs.",
        "SpaceX has reduced the cost of launching payload to orbit from $54,500/kg (Space Shuttle) to approximately $2,720/kg (Falcon 9), a 95% reduction.",
        "Bitcoin mining consumes approximately 150 TWh annually — more electricity than Argentina — while processing only 7 transactions per second compared to Visa's 65,000.",
        "El Salvador adopted Bitcoin as legal tender in 2021. By 2023, only 12% of the population actively used it for transactions, despite government incentives.",
        "According to the WHO, climate change is expected to cause approximately 250,000 additional deaths per year between 2030 and 2050, from malnutrition, malaria, diarrhoea, and heat stress.",
        "Nuclear power plants produce about 30 times less CO2 per kWh than coal and 20 times less than natural gas over their full lifecycle, according to the IPCC.",
        "Countries with mandatory voting (e.g., Australia, Belgium) consistently achieve voter turnout above 90%, compared to 55-65% in voluntary systems like the US and UK.",
        "The Pew Research Center found that political polarization in the US has increased by 36% since 2004, correlating with the rise of social media and algorithmic content curation.",
        "CRISPR gene editing costs have dropped from $5,000 per gene in 2012 to under $100 in 2024, making genetic modification increasingly accessible.",
        "In parliamentary debate, a Point of Order (POO) can be raised when a speaker violates procedural rules, makes demonstrably false claims, or engages in personal attacks rather than addressing arguments.",
        "A Point of Information (POI) is an interjection offered by the opposing team during a speech, typically lasting no more than 15 seconds, to challenge or question a point being made.",
        "The SEEC method (Statement, Explanation, Example, Conclusion) is widely regarded as one of the most effective frameworks for structuring individual arguments in competitive debate.",
        "Studies show that debate speeches delivered at 130-160 words per minute are perceived as most credible and persuasive, while speeds above 180 WPM reduce comprehension by 20%.",
    ]

    collection = _get_collection()

    # Avoid duplicating if already seeded
    if collection.count() >= len(evidence):
        return {"message": "Already seeded", "count": collection.count()}

    ids = [f"seed_{i}" for i in range(len(evidence))]
    metadatas = [{"source": "default_seed"} for _ in evidence]
    collection.add(documents=evidence, ids=ids, metadatas=metadatas)

    return {"message": "Seeded successfully", "count": len(evidence)}
