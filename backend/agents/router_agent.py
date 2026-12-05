import re
from agents.llm import call_llm

_SUMMARY_RE = re.compile(r"summar|topic[\s-]*wise", re.I)

def route_query(query: str) -> str:
    if _SUMMARY_RE.search(query):
        return "SUMMARY"
    prompt = f"""You are a query router. Classify the following user query into exactly one of these categories:
- QUIZ: user wants to generate quiz questions or MCQs
- SUMMARY: user wants a summary or key points
- EXPLAIN: user wants a simple explanation or analogy
- QA: user wants to ask a question about the document

Respond with ONLY the category word, nothing else.

Query: {query}"""
    result = call_llm(prompt, max_tokens=100).strip().upper()
    if result not in ["QUIZ", "SUMMARY", "EXPLAIN", "QA"]:
        return "QA"
    return result
