from agents.llm import call_llm

LANG_PROMPTS = {
    "english": "Respond entirely in English.",
    "hindi":   "Respond entirely in Hindi (हिंदी में जवाब दें).",
    "telugu":  "Respond entirely in Telugu (తెలుగులో సమాధానం ఇవ్వండి).",
}

def explain_agent(query: str, context: str, language: str = "english") -> str:
    lang_instruction = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])

    system = f"""You are a friendly teacher who explains complex concepts simply.
{lang_instruction}
Use analogies, real-world examples, and simple language a student can understand."""

    prompt = f"""Using the context below, explain this concept simply as if teaching a beginner:

Concept: {query}

Context from documents:
{context}

Explain using simple language, a relatable analogy, and a quick summary at the end."""

    return call_llm(prompt, system=system, max_tokens=1200)
