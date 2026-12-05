from agents.llm import call_llm

LANG_PROMPTS = {
    "english": "Respond entirely in English.",
    "hindi":   "Respond entirely in Hindi (हिंदी में जवाब दें).",
    "telugu":  "Respond entirely in Telugu (తెలుగులో సమాధానం ఇవ్వండి).",
}

def summary_agent(context: str, language: str = "english") -> str:
    lang_instruction = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])

    system = f"""You are an expert academic summarizer helping students study.
{lang_instruction}
Create clear, structured summaries that help students understand and remember the material."""

    prompt = f"""Summarize the following study material. Structure your response as:

## 📋 Key Topics
(list the main topics covered)

## 🎯 Key Concepts  
(bullet points of the most important concepts)

## 💡 Important Points to Remember
(3-5 critical takeaways a student must know)

Study Material:
{context}"""

    return call_llm(prompt, system=system, max_tokens=1500)


# ───────────────────────── detailed, topic-wise summary of WHOLE documents ─────────────────────────
SEGMENT_CHARS = 7000      # ~2300 tokens per AI call


def _summarize_segment(text: str, language: str, index: int, total: int, doc_name: str, request: str) -> str:
    lang = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])
    system = ("You are an expert teacher who writes detailed, accurate, topic-wise summaries for students. "
              f"{lang} Use markdown. Never invent facts that are not in the material.")
    part = f" (part {index} of {total})" if total > 1 else ""
    ask = f'\nThe student asked: "{request[:200]}". If the request names a specific topic or unit, concentrate on it; otherwise cover everything.\n' if request.strip() else ""
    prompt = f"""Study material{part} from "{doc_name}":
{text}
{ask}
Write a DETAILED, TOPIC-WISE summary of the material above.
- Find every distinct topic / section / sub-topic, in the order they appear.
- For EACH topic use exactly this format:

## <Topic title>
<A clear paragraph of 4-6 sentences explaining the topic in detail: what it is, how or why it works, and the important facts, figures, names and dates.>
**Key points:**
- <3-6 bullets: definitions, formulas, steps, examples, comparisons>

Rules: do not skip any topic, do not merge unrelated topics, bold important terms with **double asterisks**,
no introduction and no conclusion - start directly with the first '## ' heading. Markdown only."""
    return call_llm(prompt, system=system, max_tokens=2200).strip()


summarize_segment = _summarize_segment


def plan_summary(items: list, max_segments: int = 8):
    """Cut every document into sections. Returns (sections, truncated).
    sections = [{doc, index, total, first, text}] - the website asks for one section at a time."""
    from agents.notes_agent import split_into_segments
    items = [(n, t) for n, t in items if t and t.strip()]
    if not items:
        return [], False
    per_doc = max(1, max_segments // len(items))
    sections, truncated = [], False
    for name, text in items:
        segs, cut = split_into_segments(text, size=SEGMENT_CHARS, max_segments=per_doc)
        truncated = truncated or cut
        for i, seg in enumerate(segs, 1):
            sections.append({"doc": name, "index": i, "total": len(segs), "first": i == 1, "text": seg})
    return sections, truncated


TRUNCATED_NOTE = "> ℹ️ The document is very long, so evenly spaced sections were summarised. Ask about a specific chapter or topic for more detail."


def detailed_summary(items: list, language: str = "english", request: str = "", max_segments: int = 8) -> str:
    """items = [(document_name, full_text), ...]. Summarises the WHOLE of every document, topic by topic."""
    sections, truncated = plan_summary(items, max_segments)
    if not sections:
        return "⚠️ No readable text found in your documents."
    multi = len({s["doc"] for s in sections}) > 1
    blocks, failed = [], False
    for sec in sections:
        out = _summarize_segment(sec["text"], language, sec["index"], sec["total"], sec["doc"], request)
        if out.startswith("Error calling AI"):
            failed = True
            if not blocks:
                return f"⚠️ {out}"
            break
        head = f"# 📘 {sec['doc']}\n\n" if sec["first"] else ""
        blocks.append(("\n\n---\n\n" if sec["first"] and blocks and multi else "\n\n" if blocks else "") + head + out)
    result = "".join(blocks)
    if truncated:
        result += "\n\n" + TRUNCATED_NOTE
    if failed:
        result += "\n\n> ⚠️ Part of the document could not be summarised (AI limit reached). Wait a minute and ask again."
    return result
