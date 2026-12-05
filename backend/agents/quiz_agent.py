from agents.llm import call_llm
from agents.json_utils import extract_json


def _valid(items) -> list:
    out = []
    for q in items or []:
        try:
            if (isinstance(q, dict) and q.get("question")
                    and isinstance(q.get("options"), list) and len(q["options"]) == 4
                    and int(q.get("correct")) in (0, 1, 2, 3)):
                q["correct"] = int(q["correct"])
                q.setdefault("explanation", "")
                out.append(q)
        except Exception:
            continue
    return out


def quiz_agent(context: str, num_questions: int = 5, avoid: list = None) -> list:
    system = """You are an expert quiz generator for students.
Always respond with valid JSON only. No extra text, no markdown, just JSON."""

    avoid_block = ""
    if avoid:
        avoid_block = ("\nQuestions already asked - do NOT repeat them or ask about the same fact again:\n"
                       + "\n".join(f"- {a[:110]}" for a in avoid[-20:]) + "\n")

    prompt = f"""Generate {num_questions} multiple choice questions from this study material.
Each question must test a DIFFERENT idea.

Study Material:
{context}
{avoid_block}
Formatting rules (important, so the JSON stays valid):
- Do NOT use double quotes inside question, option or explanation text (use single quotes).
- Do NOT use backslashes or code blocks. Describe code in plain words.
- Keep each explanation to 1-2 sentences.

Respond with ONLY a JSON array in this exact format:
[
  {{
    "question": "Question text here?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correct": 0,
    "explanation": "Brief explanation of why this is correct"
  }}
]

The "correct" field is the index (0-3) of the correct option.
Generate exactly {num_questions} questions. Return ONLY the JSON array."""

    last_response = ""
    for attempt in range(2):
        last_response = call_llm(prompt, system=system, max_tokens=min(3000, 200 * num_questions + 400))
        if last_response.startswith("Error calling AI"):
            return [{
                "question": "Could not generate quiz.",
                "options": ["Try again", "Check API key", "Check backend window", "Wait a minute"],
                "correct": 2,
                "explanation": last_response,
            }]
        questions = _valid(extract_json(last_response, "array"))
        if questions:
            return questions
        print(f"[quiz] attempt {attempt + 1}: could not read AI answer: {last_response[:300]!r}")

    return [{
        "question": "Could not generate quiz. Please click generate again.",
        "options": ["Try again", "Upload more content", "Use a different topic", "Wait a minute"],
        "correct": 0,
        "explanation": "The AI answer was not in a readable format. Trying again usually works.",
    }]
