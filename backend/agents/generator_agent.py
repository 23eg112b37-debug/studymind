"""Question Generator Agent
Makes four kinds of questions from study material (documents, notes, question papers or images):

    mcq    multiple choice (4 options, 1 correct, explanation)
    fill   fill in the blank
    short  short answer (2-4 sentences)
    long   long / essay answer (structured, with key points)

Uniqueness is guaranteed in three ways:
  1. every round the AI sees a DIFFERENT random slice of the material,
  2. it is shown the questions already asked and told not to repeat them,
  3. anything that still looks like a repeat is thrown away in code and re-generated.
"""
import random
import re

from agents.llm import call_llm
from agents.json_utils import extract_json
from agents import question_history as history

KINDS = ("mcq", "fill", "match", "short", "long")

LANG_PROMPTS = {
    "english": "Write every question, option, answer and explanation in English.",
    "hindi":   "Write every question, option, answer and explanation in Hindi (हिंदी).",
    "telugu":  "Write every question, option, answer and explanation in Telugu (తెలుగు).",
}

DIFFICULTY = {
    "easy":   "All questions should be EASY (recall of basic facts and definitions).",
    "medium": "All questions should be MEDIUM (understanding and explaining ideas).",
    "hard":   "All questions should be HARD (analysis, application, comparison, reasoning).",
    "mixed":  "Use a MIX of easy, medium and hard questions.",
}

# questions per AI call, and reply size per question (keeps every call inside the token limit)
BATCH = {"mcq": 6, "fill": 8, "match": 2, "short": 6, "long": 3}
TOKENS_PER_Q = {"mcq": 170, "fill": 80, "match": 330, "short": 130, "long": 480}

JSON_RULES = """Formatting rules (important, so the JSON stays valid):
- Respond with ONLY a JSON array. No markdown fences, no text before or after.
- Do NOT use double quotes inside any text value (use single quotes instead).
- Do NOT use backslashes. Describe code or formulas in plain words.
- Never mention 'the text', 'the passage', 'the document' or 'the image' inside a question."""

SCHEMAS = {
    "mcq": """[
  {{"question": "Question text?", "options": ["option one", "option two", "option three", "option four"],
    "correct": 0, "explanation": "1-2 sentences on why it is correct", "difficulty": "easy", "topic": "sub-topic"}}
]
- options: exactly 4 plausible, clearly different options WITHOUT letter prefixes like 'A)'.
- correct: index 0-3 of the right option.""",
    "fill": """[
  {{"question": "A sentence with exactly one _____ where the key term is missing.", "answer": "missing word or phrase",
    "explanation": "1 sentence of context", "difficulty": "easy", "topic": "sub-topic"}}
]
- Use exactly five underscores (_____) for the blank, exactly ONE blank per question.
- The answer must be a key term, name, number or short phrase (1-4 words), not a whole sentence.
- The sentence must give enough context that only one answer fits.""",
    "match": """[
  {{"title": "Match the protocols with their functions",
    "pairs": [{{"left": "term, name, date or concept", "right": "its matching definition, description or function"}},
              {{"left": "second term", "right": "its match"}},
              {{"left": "third term", "right": "its match"}},
              {{"left": "fourth term", "right": "its match"}},
              {{"left": "fifth term", "right": "its match"}}],
    "difficulty": "medium", "topic": "sub-topic"}}
]
- Each item is ONE exercise with exactly 5 pairs.
- left: short (1-6 words). right: short (under 14 words). Every left matches exactly ONE right.
- All right items must be clearly different from each other - no right item may fit two left items.
- The 'right' text must not repeat the 'left' text, and the pairs must not be in any special order.""",
    "short": """[
  {{"question": "Short-answer question?", "answer": "Clear answer in 2-4 sentences (40-80 words).",
    "marks": 3, "difficulty": "medium", "topic": "sub-topic"}}
]
- marks must be 2 or 3.""",
    "long": """[
  {{"question": "Long-answer / essay question (explain, discuss, compare, describe in detail)?",
    "answer": "A complete model answer of 150-250 words: a short introduction, the main points explained in 2-3 short paragraphs, and a one-line conclusion. Separate paragraphs with a blank line.",
    "key_points": ["key point 1", "key point 2", "key point 3", "key point 4"],
    "marks": 8, "difficulty": "hard", "topic": "sub-topic"}}
]
- marks must be 5, 8 or 10. key_points: 3-6 short phrases a marker would look for.""",
}

KIND_TITLES = {
    "mcq": "multiple choice questions (MCQs)",
    "fill": "fill-in-the-blank questions",
    "match": "match-the-following exercises (each one with 5 pairs of items)",
    "short": "short-answer questions",
    "long": "long-answer (essay type) questions",
}


# ───────────────────────── cleaning ─────────────────────────
def _s(v) -> str:
    return str(v).strip() if v is not None else ""


def _diff(v) -> str:
    v = _s(v).lower()
    return v if v in ("easy", "medium", "hard") else "medium"


def _clean_mcq(q):
    opts = q.get("options")
    if not isinstance(opts, list) or len(opts) != 4:
        return None
    opts = [re.sub(r"^\s*[\(\[]?[A-Da-d][\)\]\.:]\s+", "", _s(o)) for o in opts]
    if any(not o for o in opts) or len({o.lower() for o in opts}) < 4:
        return None
    try:
        correct = int(q.get("correct"))
    except Exception:
        return None
    if correct not in (0, 1, 2, 3):
        return None
    # AI models love putting the right answer first - shuffle (unless options refer to each other)
    if not any(re.search(r"\b(all|none|both)\b.*\b(above|these)\b|\bboth\b", o.lower()) for o in opts):
        order = list(range(4))
        random.shuffle(order)
        opts = [opts[i] for i in order]
        correct = order.index(correct)
    return {"question": _s(q["question"]), "options": opts, "correct": correct,
            "explanation": _s(q.get("explanation")), "difficulty": _diff(q.get("difficulty")),
            "topic": _s(q.get("topic"))}


_BLANK = re.compile(r"_{2,}|\.{4,}|\[\s*blank\s*\]|<\s*blank\s*>|\(\s*blank\s*\)", re.I)


def _clean_fill(q):
    question, answer = _s(q.get("question")), _s(q.get("answer"))
    if not question or not answer or len(answer.split()) > 6:
        return None
    if _BLANK.search(question):
        question = _BLANK.sub("_____", question)
        # several blanks -> keep only the first one, restore the rest
        if question.count("_____") > 1:
            first = question.index("_____") + 5
            question = question[:first] + question[first:].replace("_____", "...")
    else:
        m = re.search(re.escape(answer), question, re.I)
        if not m:
            return None
        question = question[:m.start()] + "_____" + question[m.end():]
    return {"question": question, "answer": answer, "explanation": _s(q.get("explanation")),
            "difficulty": _diff(q.get("difficulty")), "topic": _s(q.get("topic"))}


def _marks(v, allowed, default):
    try:
        m = int(v)
        return m if m in allowed else default
    except Exception:
        return default


def _clean_short(q):
    if not _s(q.get("question")) or not _s(q.get("answer")):
        return None
    return {"question": _s(q["question"]), "answer": _s(q["answer"]),
            "marks": _marks(q.get("marks"), (1, 2, 3, 4), 3),
            "difficulty": _diff(q.get("difficulty")), "topic": _s(q.get("topic"))}


def _clean_long(q):
    if not _s(q.get("question")) or not _s(q.get("answer")):
        return None
    kp = q.get("key_points")
    kp = [_s(k) for k in kp if _s(k)] if isinstance(kp, list) else []
    return {"question": _s(q["question"]), "answer": _s(q["answer"]), "key_points": kp[:7],
            "marks": _marks(q.get("marks"), (5, 6, 8, 10), 8),
            "difficulty": _diff(q.get("difficulty")), "topic": _s(q.get("topic"))}


def _clean_match(q):
    pairs = q.get("pairs")
    if not isinstance(pairs, list):
        return None
    clean, seen_l, seen_r = [], set(), set()
    for p in pairs:
        if not isinstance(p, dict):
            continue
        left, right = _s(p.get("left")), _s(p.get("right"))
        if not left or not right or left.lower() == right.lower():
            continue
        if left.lower() in seen_l or right.lower() in seen_r:
            continue
        seen_l.add(left.lower()); seen_r.add(right.lower())
        clean.append((left, right))
    if len(clean) < 4:
        return None
    clean = clean[:6]
    lefts = [l for l, _ in clean]
    rights = [r for _, r in clean]
    order = list(range(len(rights)))             # Column B is shown in a shuffled order
    for _ in range(10):
        random.shuffle(order)
        if order != sorted(order):
            break
    shuffled = [rights[i] for i in order]
    answer = [order.index(i) for i in range(len(lefts))]    # for each left item: position of its match in Column B
    title = _s(q.get("title")) or "Match the following"
    return {"question": f"{title}: " + "; ".join(lefts),      # (used to detect repeated exercises)
            "title": title, "left": lefts, "right": shuffled, "answer": answer,
            "difficulty": _diff(q.get("difficulty")), "topic": _s(q.get("topic"))}


CLEANERS = {"mcq": _clean_mcq, "fill": _clean_fill, "match": _clean_match, "short": _clean_short, "long": _clean_long}


def _clean(kind: str, items) -> list:
    out = []
    for q in items or []:
        if isinstance(q, dict) and (q.get("question") or q.get("pairs")):
            try:
                c = CLEANERS[kind](q)
            except Exception:
                c = None
            if c:
                out.append(c)
    return out


# ───────────────────────── one AI call ─────────────────────────
def _batch(kind: str, context: str, n: int, difficulty: str, language: str,
           avoid: list, topic: str, material_label: str):
    """Returns (items, error_message_or_None)."""
    lang = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])
    system = ("You are an expert exam-paper setter who writes accurate, original questions for students. "
              f"{lang} You respond with valid JSON only.")

    avoid_block = ""
    if avoid:
        lines = "\n".join(f"- {a[:110]}" for a in avoid[-22:])
        avoid_block = (f"\nQUESTIONS ALREADY ASKED - do NOT repeat them, and do not ask about the same "
                       f"fact in different words. Pick DIFFERENT facts, concepts or sections:\n{lines}\n")
    focus = f"\nFocus only on this topic: {topic}\n" if topic.strip() else ""

    prompt = f"""{material_label}:
{context}
{avoid_block}{focus}
Write {n} {KIND_TITLES[kind]} based on the material above.
{DIFFICULTY.get(difficulty, DIFFICULTY['mixed'])}
- Make every question test a DIFFERENT idea; spread them across different parts of the material.
- Questions must be relevant to the subject of the material and answerable from it.
{JSON_RULES}

JSON format:
{SCHEMAS[kind].format()}
Generate exactly {n} items. Return ONLY the JSON array."""

    max_tokens = min(3300, TOKENS_PER_Q[kind] * n + 300)
    last = ""
    for attempt in range(2):
        last = call_llm(prompt, system=system, max_tokens=max_tokens)
        if last.startswith("Error calling AI"):
            return [], last
        items = _clean(kind, extract_json(last, "array"))
        if items:
            return items, None
        print(f"[generator:{kind}] attempt {attempt + 1}: unreadable answer: {last[:250]!r}")
    return [], "The AI answered in an unreadable format. Please try again."


# ───────────────────────── public API ─────────────────────────
def generate_set(kind: str, count: int, get_context, scope: str, difficulty: str = "mixed",
                 language: str = "english", topic: str = "",
                 material_label: str = "Study material"):
    """Generate `count` UNIQUE questions of one kind.
    get_context() must return a (new, random) slice of the material every time it is called.
    Returns (items, warnings)."""
    if kind not in KINDS:
        raise ValueError(f"Unknown question type: {kind}")

    collected, warnings = [], []
    session_texts = []                      # questions made in this run (also must not repeat)
    dropped = 0
    api_error = None

    for round_no in range(4):
        need = count - len(collected)
        if need <= 0:
            break
        ask = min(BATCH[kind], need + (1 if round_no else 0))
        context = get_context()
        if not context.strip():
            api_error = "No readable text found in the selected material."
            break
        avoid = history.recent(kind, scope) + session_texts
        items, err = _batch(kind, context, ask, difficulty, language, avoid, topic, material_label)
        if err:
            api_error = err
            break
        for it in items:
            if len(collected) >= count:
                break
            q = it["question"]
            if history.is_duplicate(q, kind, scope, extra=session_texts):
                dropped += 1
                session_texts.append(q)     # remember so the AI is told to avoid it too
                continue
            collected.append(it)
            session_texts.append(q)

    if collected:
        history.record(kind, scope, [c["question"] for c in collected])
    if len(collected) < count:
        if api_error and not collected:
            raise RuntimeError(api_error)
        msg = f"Only {len(collected)} of {count} unique {KIND_TITLES[kind]} could be made"
        if dropped:
            msg += f" ({dropped} repeated question(s) were skipped)"
        msg += ". The material may be too short for more unique questions, or the AI limit was reached."
        warnings.append(msg)
    return collected, warnings
