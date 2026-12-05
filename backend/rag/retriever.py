from typing import List
from rag.embeddings import get_single_embedding
from rag.vectorstore import query_vectorstore

def retrieve(query: str, n_results: int = 5) -> List[str]:
    """Retrieve relevant document chunks for a given query."""
    query_embedding = get_single_embedding(query)
    chunks = query_vectorstore(query_embedding, n_results=n_results)
    return chunks

def format_context(chunks: List[str]) -> str:
    """Format retrieved chunks into a single context string."""
    if not chunks:
        return "No relevant documents found."
    
    context_parts = []
    for i, chunk in enumerate(chunks, 1):
        context_parts.append(f"[Excerpt {i}]:\n{chunk}")
    
    return "\n\n".join(context_parts)
