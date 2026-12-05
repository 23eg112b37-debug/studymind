"""Notes Agent
Turns any document (PDF, Word, PPTX, text, scanned page, image, question paper) into study notes.

Long documents are cut into sections (split_into_segments), each section is turned into notes
(notes_for_segment) and the pieces are joined. A last 'quick revision' sheet can be added (revision_sheet).
"""
import re

from agents.llm import call_llm

LANG_PROMPTS = {
    "english": "Write the notes entirely in English.",
    "hindi":   "Write the notes entirely in Hindi (हिंदी).",
    "telugu":  "Write the notes entirely in Telugu (తెలుగు).",
}

SEGMENT_CHARS = 7000      # ~2300 tokens per AI call
MAX_SEGMENTS = 10         # ~70,000 characters per notes run

STYLES = {
    "concise": {
        "label": "Concise notes",
        "rules": """Write CONCISE study notes:
- Use '## ' headings for each topic, then short bullet points.
- Keep only the essentials: definitions, key facts, steps, formulas, dates, names.
- Bold the key terms with **double asterisks**.""",
    },
    "detailed": {
        "label": "Detailed notes",
        "rules": """Write DETAILED study notes:
- Use '## ' headings for topics and '### ' sub-headings for sub-topics.
- Under each, explain the idea in 2-4 clear sentences, then bullet the important points.
- Include definitions, reasons ('why'), processes step by step, formulas, examples and comparisons.
- Where useful, add a small markdown table (for differences/comparisons).
- Bold the key terms with **double asterisks**.""",
    },
    "exam": {
        "label": "Exam-focused notes",
        "rules": """Write EXAM-FOCUSED revision notes:
- Use '## ' headings for topics.
- For each topic give: **Definition**, **Key points** (bullets), **Formula/Diagram note** if any, and
  **Exam tip** (what examiners usually ask, common mistakes).
- Mark the most important lines with ⭐.
- Bold the key terms with **double asterisks**.""",
    },
    "paper": {
        "label": "Question paper → answer notes",
        "rules": """The material is a QUESTION PAPER. Create study notes that help a student answer it:
- Group the questions by topic using '## ' headings.
- For each question: write the question briefly in bold, then give concise model-answer notes
  (key points as bullets, with formulas/definitions) sized to its marks.
- Finish with '## Topics that need the most revision'.""",
    },
}


def split_into_segments(text: str, size: int = SEGMENT_CHARS, max_segments: int = MAX_SEGMENTS):
    """Cut text into pieces at paragraph/line boundaries. Returns (segments, was_truncated)."""
    text = text.strip()
    if not text:
        return [], False
    lines = text.splitlines()
    segments, buf, n = [], [], 0
    for line in lines:
        # a single huge line (flattened text) is cut hard
        while len(line) > size:
            cut = line.rfind(" ", 0, size)
            cut = cut if cut > size // 2 else size
            if buf:
                segments.append("\n".join(buf)); buf, n = [], 0
            segments.append(line[:cut]); line = line[cut:].lstrip()
        if n + len(line) + 1 > size and buf:
            segments.append("\n".join(buf)); buf, n = [], 0
        buf.append(line); n += len(line) + 1
    if buf:
        segments.append("\n".join(buf))

    truncated = False
    if len(segments) > max_segments:
        truncated = True
        # keep evenly spaced sections so the whole document is still represented
        step = len(segments) / max_segments
        segments = [segments[int(i * step)] for i in range(max_segments)]
    return segments, truncated


def looks_like_question_paper(text: str, filename: str = "") -> bool:
    t = text[:4000].lower()
    name = filename.lower()
    hits = sum(k in t for k in ("question paper", "time allowed", "max marks", "maximum marks", "answer all",
                                "answer any", "section a", "section-a", "part a", "part-a", "marks)", "[marks]",
                                "attempt any", "instructions to candidates", "hall ticket", "semester exam"))
    qnums = len(re.findall(r"(?m)^\s*(?:q\.?\s*)?\d{1,2}[\.\)]\s", text[:6000]))
    return hits >= 2 or (hits >= 1 and qnums >= 3) or any(k in name for k in ("paper", "question", "exam", "pyq"))


def notes_for_segment(text: str, style: str, language: str, index: int = 1, total: int = 1,
                      title: str = "", topic: str = "") -> str:
    st = STYLES.get(style, STYLES["detailed"])
    lang = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])
    system = ("You are an expert teacher who writes clear, well-organised study notes from any material. "
              f"{lang} Use markdown. Never invent facts that are not supported by the material.")
    part = f" (part {index} of {total})" if total > 1 else ""
    focus = f"\nConcentrate on this topic only: {topic}\n" if topic.strip() else ""
    prompt = f"""Material{part}{' from: ' + title if title else ''}:
{text}
{focus}
{st['rules']}
- Cover EVERYTHING important in this material; do not skip topics.
- Do not add a title line and do not mention 'part' numbers; start directly with the first '## ' heading.
- Output markdown only."""
    return call_llm(prompt, system=system, max_tokens=1700).strip()


def revision_sheet(notes: str, language: str) -> str:
    lang = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])
    system = f"You are an expert teacher making last-minute revision sheets. {lang} Use markdown."
    prompt = f"""Below are study notes. Create a QUICK REVISION SHEET from them, in this format:

## ⚡ Quick Revision
### Must-remember points
(8-10 one-line bullets)
### Key terms
(a markdown table: Term | Meaning, 6-10 rows)
### Likely exam questions
(5 short bullet questions a student should be able to answer)

Notes:
{notes[-9000:]}"""
    return call_llm(prompt, system=system, max_tokens=1200).strip()
