from agents.llm import call_llm
from agents.json_utils import extract_json

LANG_PROMPTS = {
    "english": "Respond entirely in English.",
    "hindi":   "Respond entirely in Hindi (हिंदी में जवाब दें).",
    "telugu":  "Respond entirely in Telugu (తెలుగులో సమాధానం ఇవ్వండి).",
}


def _fallback(reason: str) -> list:
    return [{
        "question": "Could not generate questions.",
        "answer": reason,
        "type": "factual",
        "difficulty": "easy",
    }]


def _clean(items) -> list:
    out = []
    for q in items or []:
        if isinstance(q, dict) and q.get("question") and q.get("answer"):
            out.append({
                "question": str(q["question"]),
                "answer": str(q["answer"]),
                "type": str(q.get("type", "factual")).lower(),
                "difficulty": str(q.get("difficulty", "medium")).lower(),
            })
    return out


def qbank_agent(context: str, num_questions: int = 10, language: str = "english", avoid: list = None) -> list:
    lang_instruction = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])

    system = f"""You are an expert academic question bank generator.
{lang_instruction}
You ONLY respond with valid JSON. No extra text, no markdown fences, just raw JSON."""

    avoid_block = ""
    if avoid:
        avoid_block = ("\nQuestions already in the bank - do NOT repeat them or ask about the same fact again:\n"
                       + "\n".join(f"- {a[:110]}" for a in avoid[-20:]) + "\n")

    prompt = f"""Analyze the following study material and generate {num_questions} high-quality, UNIQUE question-answer pairs for a student question bank.
Each question must cover a different fact or concept.

Study Material:
{context}
{avoid_block}
Generate a mix of:
- Factual questions (what, who, when)
- Conceptual questions (why, how)
- Application questions (explain with example)

Formatting rules (important, so the JSON stays valid):
- Keep every answer to 2-3 sentences.
- Do NOT use double quotes inside question or answer text (use single quotes instead).
- Do NOT use backslashes or code blocks. Describe code in plain words.

Respond with ONLY a JSON array like this:
[
  {{
    "question": "Full question text here?",
    "answer": "Clear answer here.",
    "type": "factual",
    "difficulty": "easy"
  }}
]

Types must be one of: factual, conceptual, application
Difficulty must be one of: easy, medium, hard
Generate exactly {num_questions} questions. Return ONLY the JSON array."""

    last_response = ""
    for attempt in range(2):          # try twice before giving up
        last_response = call_llm(prompt, system=system, max_tokens=min(3500, 180 * num_questions + 400))
        if last_response.startswith("Error calling AI"):
            # a real API problem (key, model, rate limit) - show it instead of blaming the PDF
            return _fallback(last_response)
        questions = _clean(extract_json(last_response, "array"))
        if questions:
            return questions
        print(f"[qbank] attempt {attempt + 1}: could not read AI answer: {last_response[:300]!r}")

    return _fallback("The AI answered, but not in a readable format. Please click Generate again. "
                     "If it keeps happening, check the backend window for '[qbank]' lines.")
