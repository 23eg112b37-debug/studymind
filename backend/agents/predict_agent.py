"""Exam Predictor Agent
Stage 1: analyse each uploaded question paper  -> subject, topics, questions, marks
Stage 2: combine all papers (+ study material if uploaded) -> predicted questions
"""
from agents.llm import call_llm
import json, re

LANG_PROMPTS = {
    "english": "Write all text values in English.",
    "hindi":   "Write all text values in Hindi (हिंदी).",
    "telugu":  "Write all text values in Telugu (తెలుగు).",
}

MAX_PAPER_CHARS = 9000   # per paper, keeps the prompt inside limits


def _parse_json(response: str, kind: str):
    """kind = 'object' or 'array'"""
    from agents.json_utils import extract_json
    return extract_json(response, kind)


def analyze_paper(paper_text: str, filename: str) -> dict:
    """Stage 1 - read one question paper."""
    system = ("You analyse university / school exam question papers. "
              "Respond with valid JSON only. No markdown fences, no extra text.")
    prompt = f"""Analyse this question paper ({filename}).

Paper text:
{paper_text[:MAX_PAPER_CHARS]}

Return ONLY a JSON object:
{{
  "subject": "subject name",
  "year": "exam year/session if visible, else unknown",
  "total_marks": 0,
  "questions": [
    {{"question": "question text (shortened if very long)", "topic": "syllabus topic/unit it belongs to", "marks": 5}}
  ]
}}
Include EVERY question you can find. If marks are not shown use 0."""
    data = _parse_json(call_llm(prompt, system=system, max_tokens=3000), "object")
    if not data or "questions" not in data:
        return {"subject": "Unknown", "year": "unknown", "total_marks": 0,
                "questions": [], "filename": filename, "error": True}
    data["filename"] = filename
    return data


def predict_questions(analyses: list, study_context: str = "",
                      num_questions: int = 10, language: str = "english") -> dict:
    """Stage 2 - predict likely questions from the paper pattern."""
    lang = LANG_PROMPTS.get(language.lower(), LANG_PROMPTS["english"])

    # Compact summary of what the papers contained
    summary_lines, topic_count = [], {}
    for a in analyses:
        summary_lines.append(f"Paper: {a.get('filename')} | Subject: {a.get('subject')} | Year: {a.get('year')}")
        for q in a.get("questions", []):
            t = (q.get("topic") or "Unknown").strip()
            topic_count[t] = topic_count.get(t, 0) + 1
            summary_lines.append(f"  - [{t}] ({q.get('marks', 0)} marks) {q.get('question', '')[:220]}")
    papers_summary = "\n".join(summary_lines)[:7000]

    system = ("You are an experienced exam-setter who predicts what will be asked in the next exam. "
              f"{lang} Respond with valid JSON only. No markdown fences, no extra text.")

    material = (f"\nStudy material uploaded by the student (use it to find topics not yet asked and to write answers):\n"
                f"{study_context[:2500]}\n") if study_context.strip() else \
               "\n(No study material uploaded - predict using the papers and your subject knowledge.)\n"

    prompt = f"""Below are previous question paper(s). Detect the SUBJECT, study the pattern
(repeated topics, mark distribution, question style) and predict the {num_questions} questions
MOST LIKELY to appear in the next exam.

PREVIOUS PAPERS:
{papers_summary}
{material}
Rules for predicting:
- Topics asked repeatedly across papers get a higher likelihood.
- Important topics NOT asked recently (gap topics) are also strong candidates.
- Match the marks pattern (e.g. 2-mark short, 5-mark, 10-mark long questions).
- Do NOT copy an old question word for word - write fresh exam-style questions.

Return ONLY a JSON object:
{{
  "subject": "detected subject",
  "pattern_summary": "2-3 sentences about the paper pattern and marks distribution",
  "important_topics": [{{"topic": "name", "reason": "why it is important"}}],
  "predictions": [
    {{
      "question": "predicted question text",
      "topic": "topic",
      "marks": 5,
      "likelihood": 85,
      "reason": "why this is likely to come",
      "answer_hint": "key points a good answer must contain (3-5 short points)"
    }}
  ]
}}
likelihood is an integer 0-100. Sort predictions by likelihood, highest first.
Give exactly {num_questions} predictions. Return ONLY the JSON object."""

    data = _parse_json(call_llm(prompt, system=system, max_tokens=3500), "object")
    if not data or "predictions" not in data:
        return {
            "subject": analyses[0].get("subject", "Unknown") if analyses else "Unknown",
            "pattern_summary": "Could not generate predictions. Please try again.",
            "important_topics": [],
            "predictions": [],
            "topic_frequency": [],
        }

    # Real frequency numbers come from the papers (not guessed by the AI)
    data["topic_frequency"] = sorted(
        [{"topic": t, "count": c} for t, c in topic_count.items()],
        key=lambda x: -x["count"])[:12]
    data["papers_analysed"] = len(analyses)
    return data
