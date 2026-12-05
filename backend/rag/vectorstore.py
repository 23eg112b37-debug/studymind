import chromadb
from chromadb.utils import embedding_functions
import os
import random
import re

from auth import DB_DIR

CHROMA_PATH = os.path.join(DB_DIR, "chroma")

import threading
from auth import current_uid

_client = None
_ef = None
_collections = {}
_lock = threading.Lock()
LEGACY_NAME = "study_docs"


def _collection_name() -> str:
    """Every user has their own index. User #1 keeps the documents that existed before accounts were added."""
    uid = current_uid()
    return LEGACY_NAME if uid in (None, 1) else f"study_u{uid}"


def get_collection():
    global _client, _ef
    name = _collection_name()
    with _lock:
        if name not in _collections:
            if _client is None:
                _client = chromadb.PersistentClient(path=CHROMA_PATH)
                if os.getenv("EMBEDDINGS", "").lower() == "onnx":
                    # Same MiniLM model, but runs on onnxruntime: no PyTorch, ~10x smaller & far less RAM (for small servers)
                    _ef = embedding_functions.DefaultEmbeddingFunction()
                else:
                    _ef = embedding_functions.SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
            _collections[name] = _client.get_or_create_collection(name=name, embedding_function=_ef)
        return _collections[name]


def add_chunks(chunks: list[str], doc_id: str):
    """Add a document's chunks WITHOUT touching other documents.
    If the same doc_id is uploaded again, only that document is replaced."""
    collection = get_collection()
    delete_doc(doc_id)

    ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
    collection.add(
        documents=chunks,
        ids=ids,
        metadatas=[{"doc_id": doc_id} for _ in chunks]
    )


def delete_doc(doc_id: str):
    collection = get_collection()
    try:
        existing = collection.get(where={"doc_id": doc_id})["ids"]
        if existing:
            collection.delete(ids=existing)
    except Exception:
        pass


def list_doc_ids() -> list[str]:
    """Documents currently stored (survives server restarts)."""
    collection = get_collection()
    if collection.count() == 0:
        return []
    metas = collection.get(include=["metadatas"])["metadatas"]
    return sorted({m["doc_id"] for m in metas if m and "doc_id" in m})


def _where(doc_ids):
    if not doc_ids:
        return None
    return {"doc_id": doc_ids[0]} if len(doc_ids) == 1 else {"doc_id": {"$in": list(doc_ids)}}


def retrieve(query: str, n_results: int = 5, doc_ids: list = None) -> list[str]:
    """Semantic search. If doc_ids is given, only those documents are searched."""
    collection = get_collection()
    count = collection.count()
    if count == 0:
        return []
    where = _where(doc_ids)
    if where:
        count = len(collection.get(where=where, include=[])["ids"])
        if count == 0:
            return []
    n = min(n_results, count)
    kwargs = {"query_texts": [query], "n_results": n}
    if where:
        kwargs["where"] = where
    results = collection.query(**kwargs)
    return results["documents"][0] if results["documents"] else []


def clear_all():
    collection = get_collection()
    try:
        all_ids = collection.get()["ids"]
        if all_ids:
            collection.delete(ids=all_ids)
    except Exception:
        pass


def get_doc_text(doc_id: str, overlap: int = 50) -> str:
    """Rebuild a document's text from its stored chunks (removes the chunk overlap)."""
    collection = get_collection()
    res = collection.get(where={"doc_id": doc_id})
    pairs = list(zip(res["ids"] or [], res["documents"] or []))

    def order(p):
        m = re.search(r"_chunk_(\d+)$", p[0])
        return int(m.group(1)) if m else 0

    pairs.sort(key=order)
    parts = []
    for i, (_, doc) in enumerate(pairs):
        words = doc.split()
        parts.append(" ".join(words if i == 0 else words[overlap:]))
    return "\n".join(parts)


def sample_chunks(doc_ids: list = None, n: int = 3) -> list[str]:
    """Pick n RANDOM chunks, spread evenly across the chosen documents (all documents if none chosen).
    Random picking is what makes every generation use different parts of the material."""
    collection = get_collection()
    if collection.count() == 0:
        return []
    ids = [d for d in (doc_ids or list_doc_ids())]
    if not ids:
        return []
    random.shuffle(ids)
    per_doc = max(1, -(-n // len(ids)))          # ceil(n / docs)
    picked = []
    for d in ids:
        docs = collection.get(where={"doc_id": d})["documents"] or []
        if docs:
            picked.extend(random.sample(docs, min(per_doc, len(docs))))
    random.shuffle(picked)
    return picked[:max(n, min(len(ids), len(picked)))]


def get_all_chunks(n: int = 20) -> list[str]:
    """Up to n chunks, chosen at RANDOM and spread across all uploaded documents,
    so Quiz / Summary / Q-Bank cover every document and differ on every click."""
    return sample_chunks(None, n)
