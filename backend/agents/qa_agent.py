from agents.llm import call_llm

def qa_agent(query: str, context: str) -> str:
    system = """You are a precise academic Q&A assistant. 
Answer ONLY based on the provided context. 
If the answer is not in the context, say: 'This information is not present in the uploaded documents.'
Be clear, accurate, and concise."""
    
    prompt = f"""Context from uploaded documents:
{context}

Question: {query}

Answer based strictly on the context above:"""
    
    return call_llm(prompt, system=system, max_tokens=1000)
