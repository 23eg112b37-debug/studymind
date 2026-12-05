from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import os, shutil, io, json, random, re
from dotenv import load_dotenv
load_dotenv()

from rag.loader import load_document, SUPPORTED_EXTS, IMAGE_EXTS, SUPPORTED_LABEL
from rag.chunker import chunk_text
from rag.vectorstore import (add_chunks, retrieve, clear_all, get_all_chunks, delete_doc, list_doc_ids,
                             get_doc_text, sample_chunks)
from agents import question_history as qhistory
from agents.router_agent import route_query
from agents.qa_agent import qa_agent
from agents.summary_agent import summary_agent, detailed_summary, plan_summary, summarize_segment, TRUNCATED_NOTE
from agents.explain_agent import explain_agent
from agents.quiz_agent import quiz_agent
from analytics import save_quiz_result, get_analytics
from auth import router as auth_router, auth_middleware, user_path

def _ctx(chunks, max_chars):
    """Join chunks, giving EACH chunk an equal share so every document stays represented."""
    if not chunks:
        return ""
    per = max(400, max_chars // len(chunks))
    return "\n\n".join(c[:per] for c in chunks)


def _scope(doc_ids):
    """Identifies WHICH material a question was made from, so history only blocks repeats of the same material."""
    ids = sorted(doc_ids or list_doc_ids())
    return "docs:" + ",".join(ids) if ids else "adhoc"


def _unique(questions, kind, scope):
    """Drop repeats of earlier questions and remember the new ones. Error placeholders are passed through untouched."""
    if not questions or str(questions[0].get("question", "")).startswith("Could not generate"):
        return questions
    kept, seen = [], []
    for q in questions:
        text = q.get("question", "")
        if qhistory.is_duplicate(text, kind, scope, extra=seen):
            continue
        kept.append(q); seen.append(text)
    kept = kept or questions            # never return an empty list
    qhistory.record(kind, scope, [q.get("question", "") for q in kept])
    return kept


def _doc_texts(ids=None):
    """[(document name, full text)] for the user's documents (all, or only `ids`)."""
    available = list_doc_ids()
    ids = [d for d in (ids or available) if d in available]
    out = []
    for d in ids:
        path = os.path.join(text_dir(), d + ".txt")
        if os.path.exists(path):
            with open(path, encoding="utf-8", errors="ignore") as f:
                t = f.read()
        else:
            t = get_doc_text(d)
        if t.strip():
            out.append((d, t))
    return out


_SHORT_RE = re.compile(r"\b(short|brief|quick|one[- ]line|tl;?dr|in a nutshell|few lines)\b", re.I)


app = FastAPI(title="StudyMind API")
app.middleware("http")(auth_middleware)
app.include_router(auth_router)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

# Every user has their own folders (see auth.user_path)
def upload_dir(): return user_path("uploads")
def paper_dir():  return user_path("papers")
def text_dir():   return user_path("texts")   # full extracted text of each document


def _safe_name(name: str) -> str:
    return os.path.basename((name or "").replace("\\", "/")) or "file"


def _read_upload(file: UploadFile, tmp_prefix: str = "_tmp_") -> str:
    """Save an uploaded file temporarily, extract its text, delete the temp file."""
    name = _safe_name(file.filename)
    ext = os.path.splitext(name)[1].lower()
    if ext not in SUPPORTED_EXTS:
        raise HTTPException(400, f"File type {ext or '(none)'} not supported. Use {SUPPORTED_LABEL}.")
    tmp = os.path.join(upload_dir(), tmp_prefix + name)
    with open(tmp, "wb") as f:
        shutil.copyfileobj(file.file, f)
    try:
        return load_document(tmp)
    except RuntimeError as e:                      # vision / OCR failure
        raise HTTPException(500, str(e))
    finally:
        try: os.remove(tmp)
        except Exception: pass

# Max study documents at once. ChatGPT-style limit is ~4, ours is 10.
MAX_DOCS = int(os.getenv("MAX_DOCS", 10))
MAX_PAPERS = 5

class ChatRequest(BaseModel):
    query: str
    language: str = "english"

class SummaryRequest(BaseModel):
    language: str = "english"

class QuizRequest(BaseModel):
    num_questions: int = 5
    topic: str = "General"

class QuizResultRequest(BaseModel):
    score: int
    total: int
    topic: str = "General"

@app.get("/health")
def health():
    return {"status": "running", "message": "StudyMind API is live!"}

@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    name = _safe_name(file.filename)
    ext = os.path.splitext(name)[1].lower()
    if ext not in SUPPORTED_EXTS:
        raise HTTPException(400, f"File type {ext or '(none)'} not supported. Use {SUPPORTED_LABEL}.")

    doc_id = os.path.splitext(name)[0]
    current = list_doc_ids()
    if doc_id not in current and len(current) >= MAX_DOCS:
        raise HTTPException(400, f"Limit reached: max {MAX_DOCS} documents. Delete one first.")

    file_path = os.path.join(upload_dir(), name)
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
    try:
        text = load_document(file_path)
    except RuntimeError as e:
        raise HTTPException(500, str(e))
    if not text.strip():
        hint = " For scanned PDFs / images the AI vision model must be available (see GROQ_VISION_MODEL)." \
               if ext in IMAGE_EXTS or ext == ".pdf" else ""
        raise HTTPException(400, "Could not extract text from this file." + hint)
    chunks = chunk_text(text)
    add_chunks(chunks, doc_id)   # only replaces the SAME document, keeps others
    with open(os.path.join(text_dir(), doc_id + ".txt"), "w", encoding="utf-8") as f:
        f.write(text)            # full text with its line breaks (used for notes)
    return {"status": "success", "filename": name, "chunks": len(chunks),
            "total_docs": len(list_doc_ids()), "max_docs": MAX_DOCS}

@app.get("/documents")
def list_documents():
    docs = list_doc_ids()
    return {"documents": docs, "count": len(docs), "max_docs": MAX_DOCS}

@app.delete("/documents/{doc_id}")
def delete_one_document(doc_id: str):
    delete_doc(doc_id)
    try: os.remove(os.path.join(text_dir(), doc_id + ".txt"))
    except Exception: pass
    for f in os.listdir(upload_dir()):
        if os.path.splitext(f)[0] == doc_id:
            try: os.remove(os.path.join(upload_dir(), f))
            except: pass
    return {"status": "deleted", "documents": list_doc_ids()}

@app.delete("/documents")
def clear_documents():
    clear_all()
    for d in (upload_dir(), text_dir()):
        for f in os.listdir(d):
            try: os.remove(os.path.join(d, f))
            except: pass
    return {"status": "cleared"}

@app.post("/chat")
def chat(req: ChatRequest):
    agent_type = route_query(req.query)
    context_chunks = retrieve(req.query, n_results=5)
    if not context_chunks:
        return {"answer": "⚠️ No documents uploaded yet. Please upload a document first.", "agent": "system"}
    context = _ctx(context_chunks, 7000)
    language = req.language

    if agent_type == "SUMMARY":
        if _SHORT_RE.search(req.query):                     # student asked for a short one
            answer = summary_agent(context, language)
        else:                                               # default: detailed, topic-wise, whole document
            answer = detailed_summary(_doc_texts(), language, req.query)
    elif agent_type == "EXPLAIN":
        answer = explain_agent(req.query, context, language)
    elif agent_type == "QUIZ":
        questions = quiz_agent(context, num_questions=3)
        answer = "Here are 3 quick quiz questions:\n\n"
        for i, q in enumerate(questions, 1):
            answer += f"**Q{i}:** {q['question']}\n"
            for j, opt in enumerate(q['options']):
                answer += f"  {'ABCD'[j]}) {opt}\n"
            answer += f"✅ Answer: {'ABCD'[q['correct']]}) {q['options'][q['correct']]}\n\n"
    else:
        answer = qa_agent(req.query, context)

    return {"answer": answer, "agent": agent_type}

@app.post("/summary")
def summarize(req: SummaryRequest):
    chunks = get_all_chunks(n=10)
    if not chunks:
        raise HTTPException(400, "No documents uploaded yet.")
    return {"summary": detailed_summary(_doc_texts(), req.language)}

class SummaryPrepareReq(BaseModel):
    doc_ids: list[str] = []


class SummarySectionReq(BaseModel):
    text: str
    doc: str = ""
    index: int = 1
    total: int = 1
    language: str = "english"
    request: str = ""


@app.post("/summary/prepare")
def summary_prepare(req: SummaryPrepareReq):
    """Step 1 of the chat summary: split the documents into sections (the website then asks for them one by one,
    so no single web request runs long enough to be cut off by a hosting provider)."""
    items = _doc_texts(req.doc_ids or None)
    if not items:
        raise HTTPException(400, "No documents uploaded yet. Please upload a document first.")
    sections, truncated = plan_summary(items)
    return {"sections": sections, "truncated": truncated, "note": TRUNCATED_NOTE if truncated else ""}


@app.post("/summary/section")
def summary_section(req: SummarySectionReq):
    out = summarize_segment(req.text, req.language, req.index, req.total, req.doc, req.request)
    if out.startswith("Error calling AI"):
        raise HTTPException(502, out)
    return {"summary": out}


@app.post("/quiz")
def generate_quiz(req: QuizRequest):
    chunks = get_all_chunks(n=10)
    if not chunks:
        raise HTTPException(400, "No documents uploaded yet.")
    context = _ctx(chunks, 9000)
    scope = _scope(None)
    questions = quiz_agent(context, num_questions=req.num_questions, avoid=qhistory.recent("mcq", scope))
    questions = _unique(questions, "mcq", scope)
    return {"questions": questions, "topic": req.topic}

@app.post("/explain")
def explain(req: ChatRequest):
    context_chunks = retrieve(req.query, n_results=4)
    if not context_chunks:
        raise HTTPException(400, "No documents uploaded yet.")
    context = _ctx(context_chunks, 7000)
    return {"explanation": explain_agent(req.query, context, req.language)}

@app.post("/quiz/result")
def submit_quiz_result(req: QuizResultRequest):
    result = save_quiz_result(req.score, req.total, req.topic)
    return {"status": "saved", "result": result}

@app.get("/analytics")
def analytics():
    return get_analytics()


# ── Question Bank ────────────────────────────────────────────────────────────
from agents.qbank_agent import qbank_agent

class QBankRequest(BaseModel):
    num_questions: int = 10
    language: str = "english"

@app.post("/qbank")
def generate_qbank(req: QBankRequest):
    chunks = get_all_chunks(n=12)
    if not chunks:
        raise HTTPException(400, "No documents uploaded yet. Please upload a PDF first.")
    context = _ctx(chunks, 9000)
    scope = _scope(None)
    questions = qbank_agent(context, num_questions=req.num_questions, language=req.language,
                            avoid=qhistory.recent("qbank", scope))
    questions = _unique(questions, "qbank", scope)
    return {"questions": questions, "total": len(questions), "language": req.language}


# ── Exam Predictor ───────────────────────────────────────────────────────────
from agents.predict_agent import analyze_paper, predict_questions

class PredictRequest(BaseModel):
    num_questions: int = 10
    language: str = "english"

def _paper_files():
    return sorted(f for f in os.listdir(paper_dir()) if f.endswith(".json"))

@app.post("/papers/upload")
async def upload_paper(file: UploadFile = File(...)):
    """Upload a previous question paper. Kept SEPARATE from study material."""
    name = _safe_name(file.filename)
    if len(_paper_files()) >= MAX_PAPERS and f"{name}.json" not in _paper_files():
        raise HTTPException(400, f"Limit reached: max {MAX_PAPERS} question papers. Delete one first.")
    text = _read_upload(file, "_paper_")
    if not text.strip():
        raise HTTPException(400, "Could not read text from this paper.")

    analysis = analyze_paper(text, name)
    if analysis.get("error"):
        raise HTTPException(500, "AI could not analyse this paper. Please try again.")
    with open(os.path.join(paper_dir(), f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump(analysis, f, ensure_ascii=False)
    return {"status": "success", "filename": name, "subject": analysis.get("subject"),
            "year": analysis.get("year"), "questions_found": len(analysis.get("questions", []))}

@app.get("/papers")
def list_papers():
    out = []
    for fn in _paper_files():
        with open(os.path.join(paper_dir(), fn), encoding="utf-8") as f:
            a = json.load(f)
        out.append({"filename": a.get("filename"), "subject": a.get("subject"),
                    "year": a.get("year"), "questions_found": len(a.get("questions", []))})
    return {"papers": out, "max_papers": MAX_PAPERS}

@app.delete("/papers/{filename}")
def delete_paper(filename: str):
    path = os.path.join(paper_dir(), f"{filename}.json")
    if os.path.exists(path):
        os.remove(path)
    return {"status": "deleted"}

@app.post("/predict")
def predict(req: PredictRequest):
    analyses = []
    for fn in _paper_files():
        with open(os.path.join(paper_dir(), fn), encoding="utf-8") as f:
            analyses.append(json.load(f))
    if not analyses:
        raise HTTPException(400, "Upload at least one question paper first.")
    study_chunks = get_all_chunks(n=6)
    context = _ctx(study_chunks, 3000)
    return predict_questions(analyses, context, req.num_questions, req.language)


# ═════════════════════════════════════════════════════════════════════════════
#  NEW: Question Generator  (MCQ · fill in the blank · short answer · long answer)
# ═════════════════════════════════════════════════════════════════════════════
from agents.generator_agent import generate_set, KINDS

MAX_PER_TYPE = 20


class GenerateRequest(BaseModel):
    kind: str                         # mcq | fill | short | long
    count: int = 5
    difficulty: str = "mixed"         # easy | medium | hard | mixed
    language: str = "english"
    topic: str = ""                   # optional focus topic
    source: str = "documents"         # documents | text   (text = pasted text OR text read from images)
    doc_ids: list[str] = []           # empty = all uploaded documents
    text: str = ""


def _window(chunk: str, size: int) -> str:
    """A random window of a chunk, starting at a sentence boundary - so repeat runs see different text."""
    if len(chunk) <= size:
        return chunk
    start = random.randint(0, len(chunk) - size)
    m = re.search(r"[\.\?!\n]\s+", chunk[start:start + 300])
    if m:
        start += m.end()
    return chunk[start:start + size]


def _build_context(chunks: list, max_chars: int = 6000) -> str:
    if not chunks:
        return ""
    per = max(600, max_chars // len(chunks))
    return "\n\n".join(_window(c, per) for c in chunks)


@app.post("/generate")
def generate(req: GenerateRequest):
    """Generate ONE type of question. The website calls this once per type so results appear as they finish."""
    kind = req.kind.lower().strip()
    if kind not in KINDS:
        raise HTTPException(400, f"kind must be one of: {', '.join(KINDS)}")
    count = max(1, min(int(req.count), MAX_PER_TYPE))
    difficulty = req.difficulty.lower() if req.difficulty.lower() in ("easy", "medium", "hard", "mixed") else "mixed"

    if req.source == "text":
        text = req.text.strip()
        if len(text) < 40:
            raise HTTPException(400, "There is not enough text to make questions from. Add more text or a clearer image.")
        pieces = chunk_text(text, chunk_size=300, overlap=0)
        scope = "adhoc"
        label = "Study material (notes / image content)"

        def get_context():
            k = min(len(pieces), 3)
            return _build_context(random.sample(pieces, k) if len(pieces) > k else pieces)
    else:
        available = list_doc_ids()
        if not available:
            raise HTTPException(400, "No documents uploaded yet. Upload a document, image or notes first.")
        ids = [d for d in req.doc_ids if d in available] or available
        scope = _scope(ids)
        label = "Study material"
        pool = retrieve(req.topic, n_results=12, doc_ids=ids) if req.topic.strip() else []

        def get_context():
            if pool:
                return _build_context(random.sample(pool, min(3, len(pool))))
            return _build_context(sample_chunks(ids, n=3))

    try:
        items, warnings = generate_set(kind, count, get_context, scope, difficulty,
                                       req.language, req.topic, label)
    except RuntimeError as e:
        raise HTTPException(502, str(e))
    for i, it in enumerate(items):
        it["id"] = f"{kind}-{random.randint(100000, 999999)}-{i}"
    return {"kind": kind, "items": items, "requested": count, "warnings": warnings}


@app.post("/extract")
async def extract_from_files(files: list[UploadFile] = File(...)):
    """Read one or more IMAGES (or any supported file) and return their text - used to make questions from pictures."""
    if not files:
        raise HTTPException(400, "No file received.")
    if len(files) > 4:
        raise HTTPException(400, "Please send at most 4 files at a time.")
    parts = []
    for f in files:
        text = _read_upload(f, "_extract_").strip()
        if text:
            parts.append(text if len(files) == 1 else f"[{_safe_name(f.filename)}]\n{text}")
    if not parts:
        raise HTTPException(400, "Could not read any text or content from the file(s). Try a clearer image.")
    return {"text": "\n\n".join(parts)[:20000]}


@app.get("/generate/history")
def generate_history():
    return {"counts": qhistory.counts()}


@app.delete("/generate/history")
def generate_history_clear():
    qhistory.clear()
    return {"status": "cleared"}


# ═════════════════════════════════════════════════════════════════════════════
#  NEW: Notes generator  (any document / PDF / Word / PPTX / image / question paper)
# ═════════════════════════════════════════════════════════════════════════════
from agents.notes_agent import (split_into_segments, looks_like_question_paper,
                                notes_for_segment, revision_sheet, STYLES)


@app.post("/notes/prepare")
async def notes_prepare(source: str = Form("documents"),
                        doc_ids: str = Form("[]"),
                        file: UploadFile = File(None)):
    """Step 1: get the text (from an uploaded file or from stored documents) and split it into sections."""
    title, text = "", ""
    if source == "file":
        if file is None:
            raise HTTPException(400, "Please choose a file.")
        title = _safe_name(file.filename)
        text = _read_upload(file, "_notes_")
    else:
        try:
            wanted = json.loads(doc_ids or "[]")
        except Exception:
            wanted = []
        available = list_doc_ids()
        if not available:
            raise HTTPException(400, "No documents uploaded yet.")
        ids = [d for d in wanted if d in available] or available
        parts = []
        for d in ids:
            path = os.path.join(text_dir(), d + ".txt")
            if os.path.exists(path):
                with open(path, encoding="utf-8", errors="ignore") as f:
                    t = f.read()
            else:
                t = get_doc_text(d)
            if t.strip():
                parts.append(f"=== {d} ===\n{t}" if len(ids) > 1 else t)
        text = "\n\n".join(parts)
        title = ids[0] if len(ids) == 1 else f"{len(ids)} documents"

    if len(text.strip()) < 30:
        raise HTTPException(400, "Not enough readable text found to make notes.")
    segments, truncated = split_into_segments(text)
    return {"title": os.path.splitext(title)[0] or "Notes", "segments": segments, "total_chars": len(text),
            "truncated": truncated, "is_question_paper": looks_like_question_paper(text, title),
            "styles": {k: v["label"] for k, v in STYLES.items()}}


class NotesSectionRequest(BaseModel):
    text: str
    style: str = "detailed"
    language: str = "english"
    index: int = 1
    total: int = 1
    title: str = ""
    topic: str = ""
    mode: str = "notes"               # notes | revision


@app.post("/notes/section")
def notes_section(req: NotesSectionRequest):
    """Step 2 (repeated per section): turn one section into notes. mode=revision builds the closing revision sheet."""
    if req.mode == "revision":
        out = revision_sheet(req.text, req.language)
    else:
        out = notes_for_segment(req.text, req.style, req.language, req.index, req.total, req.title, req.topic)
    if out.startswith("Error calling AI"):
        raise HTTPException(502, out)
    return {"notes": out}


class NotesDocxRequest(BaseModel):
    title: str = "Study Notes"
    markdown: str


def _markdown_to_docx(title: str, md: str) -> bytes:
    from docx import Document
    doc = Document()
    doc.add_heading(title, level=0)

    def add_runs(par, text):
        for i, piece in enumerate(re.split(r"\*\*(.+?)\*\*", text)):
            if piece:
                par.add_run(piece).bold = (i % 2 == 1)

    table_rows = []

    def flush_table():
        nonlocal table_rows
        rows = [r for r in table_rows if not re.fullmatch(r"\s*\|?[\s:\-|]+\|?\s*", r)]
        cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
        if cells:
            ncol = max(len(r) for r in cells)
            t = doc.add_table(rows=len(cells), cols=ncol)
            t.style = "Table Grid"
            for ri, row in enumerate(cells):
                for ci in range(ncol):
                    cell = t.cell(ri, ci)
                    cell.text = ""
                    add_runs(cell.paragraphs[0], row[ci] if ci < len(row) else "")
                    if ri == 0:
                        for r in cell.paragraphs[0].runs:
                            r.bold = True
        table_rows = []

    for raw in md.splitlines():
        line = raw.rstrip()
        if line.strip().startswith("|"):
            table_rows.append(line); continue
        if table_rows:
            flush_table()
        if not line.strip():
            continue
        if line.strip() == "---":
            continue
        m = re.match(r"^(#{1,4})\s+(.*)", line)
        if m:
            doc.add_heading(m.group(2).replace("**", ""), level=min(len(m.group(1)), 3))
        elif re.match(r"^\s*[-*•]\s+", line):
            add_runs(doc.add_paragraph(style="List Bullet"), re.sub(r"^\s*[-*•]\s+", "", line))
        elif re.match(r"^\s*\d+[\.\)]\s+", line):
            add_runs(doc.add_paragraph(style="List Number"), re.sub(r"^\s*\d+[\.\)]\s+", "", line))
        else:
            add_runs(doc.add_paragraph(), line)
    if table_rows:
        flush_table()
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@app.post("/notes/docx")
def notes_docx(req: NotesDocxRequest):
    data = _markdown_to_docx(req.title or "Study Notes", req.markdown)
    safe = re.sub(r"[^A-Za-z0-9_\-]+", "_", req.title or "notes")[:60] or "notes"
    return StreamingResponse(io.BytesIO(data),
                             media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                             headers={"Content-Disposition": f'attachment; filename="{safe}.docx"'})


# ═════════════════════════════════════════════════════════════════════════════
#  Deployment: serve the website AND the API from one address
#  (only when SERVE_FRONTEND=1; normal local development is unchanged)
#     website  ->  https://your-link/            API  ->  https://your-link/api/...
# ═════════════════════════════════════════════════════════════════════════════
from fastapi import FastAPI as _FastAPI
from starlette.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as _StarletteHTTPException

_HERE = os.path.dirname(os.path.abspath(__file__))


class _SPAStatic(StaticFiles):
    """Serves the built React site; unknown paths (like /chat after a page refresh) get index.html."""
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except _StarletteHTTPException as ex:
            if ex.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


def _find_site_dir():
    for d in (os.path.join(_HERE, "static"), os.path.join(_HERE, "..", "frontend", "dist")):
        if os.path.isfile(os.path.join(d, "index.html")):
            return d
    return None


site = app
if os.getenv("SERVE_FRONTEND", "").lower() in ("1", "true", "yes"):
    _dir = _find_site_dir()
    if _dir:
        site = _FastAPI(title="StudyMind", docs_url=None, redoc_url=None, openapi_url=None)

        @site.get("/health")
        def _site_health():
            return {"status": "ok"}

        site.mount("/api", app)
        site.mount("/", _SPAStatic(directory=_dir, html=True))
    else:
        print("[deploy] SERVE_FRONTEND is on but no built website was found (backend/static or frontend/dist).")
