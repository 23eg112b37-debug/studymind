# 🎓 StudyMind AI — Agentic RAG Study Assistant

An AI-powered study platform using **Multi-Agent Architecture** + **RAG (Retrieval-Augmented Generation)**.

## Features
- 📄 Upload up to **10** files at once — **PDF (even scanned), Word (.docx), PowerPoint (.pptx), TXT, MD and images**
- 🪄 **Question Generator** — MCQs, fill in the blanks, short answers and long answers from your documents, pasted notes or **images**. Never repeats a question (see below)
- 📝 **Notes Maker** — study notes from any PDF / Word / PPTX / image / question paper, in 4 styles + quick-revision sheet, export to Word / Markdown
- 🔮 **Exam Predictor** — upload past question papers, AI detects the subject, finds the pattern and predicts likely questions
- 💬 AI Chat with smart agent routing
- 📝 MCQ Quiz Generator with XP & badges
- 📊 Progress Analytics (topic-by-topic skill tracking)
- 🤖 10 specialized agents: Router, QA, Summary, Explain, Quiz, QBank, Predictor, Generator, Notes, Vision

## Tech Stack
- **Frontend**: React + Tailwind CSS + Vite
- **Backend**: FastAPI + Python
- **AI**: Groq API (openai/gpt-oss-120b for text, a Qwen vision model for images)
- **Vector DB**: ChromaDB
- **Embeddings**: Sentence Transformers (all-MiniLM-L6-v2)
- **PDF Processing**: pdfplumber

---

## SETUP — FOLLOW EXACTLY

### Step 1: Get a Groq API key
Create a free key at https://console.groq.com/keys

### Step 2: Create .env file
Copy `backend/.env.example` to `backend/.env` (not .env.txt) and paste your key:
```
GROQ_API_KEY=your_key_here
```

### Terminal 1 — Backend
```bash
cd "C:\path\to\study-assistant\backend"
py -3.11 -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python run.py
```
→ Wait for: `Uvicorn running on http://0.0.0.0:8000`

> **After updating to this version run `pip install -r requirements.txt` again** (adds python-docx, python-pptx, pillow) and
> `npm install` in the frontend (adds remark-gfm).

NOTE: First run downloads the embedding model (~90MB). This is normal. Wait for it.

### Terminal 2 — Frontend
Open a NEW terminal window:
```bash
cd "C:\path\to\study-assistant\frontend"
npm install
npm run dev
```
→ Open http://localhost:5173 in your browser

### Step 3: Use the App
1. Click **Upload** → upload a PDF or TXT file
2. Click **Chat** → ask questions about it
3. Click **Quiz** → generate MCQs and earn XP
4. Click **Progress** → see your analytics

---

## Agent Architecture
```
User Query
    ↓
Router Agent (determines intent)
    ↓
┌───────────────────────────────┐
│ QA Agent    → answers questions from docs
│ Summary     → key points & concepts  
│ Explain     → simple analogies
│ Quiz Agent  → generates MCQs
└───────────────────────────────┘
    ↓
ChromaDB (vector search)
    ↓
Claude AI (generates response)
```

## Troubleshooting
- **Backend not starting**: Make sure Python 3.11 is installed (`py -3.11 --version`)
- **"Could not reach backend"**: Make sure Terminal 1 shows Uvicorn running AND Terminal 2 is also running
- **"No documents"**: Upload a PDF or TXT file first before chatting
- **Embedding download slow**: First run downloads ~90MB model. Just wait.

## Changing the limits
- Study documents: set `MAX_DOCS=10` in `backend/.env` (default 10)
- Question papers: `MAX_PAPERS` in `backend/main.py` (default 5)

## Exam Predictor — how it works
1. Each uploaded paper is analysed (subject, topics, marks, questions) and saved.
2. Topic frequency across papers is counted in code (real numbers, not guessed).
3. The Predictor Agent combines the pattern + your study notes (if uploaded) and returns
   questions with a likelihood %, reason and answer hints.


## Question Generator (new)
Open **Generate**. Pick the material (your uploaded documents / an image / pasted text), choose how many of each type
(MCQ, fill in the blank, short answer, long answer), difficulty and language, then press Generate.

**Questions from images:** choose the *Image* tab, drop up to 3 pictures (textbook page, handwritten notes, diagram, slide,
question paper). A vision model reads the text and describes the diagrams; you can edit what it read before generating.

**Why questions never repeat** (`agents/generator_agent.py`, `agents/question_history.py`):
1. Every round the AI sees a *different random slice* of your material (not always the first pages).
2. It is shown the questions already asked (kept in `database/question_history.json`) and told to avoid them.
3. Any repeat that still slips through is detected in code (word-overlap check) and re-generated.
4. MCQ options are shuffled so the right answer is not always option A.
The Quiz and Q-Bank pages use the same memory. Use **Reset memory** on the Generate page to start fresh.

## Notes Maker (new)
Open **Notes**. Use your uploaded documents, or upload any file just for the notes (PDF, Word, PowerPoint, TXT, image,
question paper). Styles: Concise, Detailed, Exam-focused, Question-paper → answer notes (Auto picks for you).
Long files are processed section by section; export as Word (.docx), Markdown, or print to PDF.

## Reading scanned PDFs and images
Pages with no text layer are read by a Groq vision model (up to `MAX_OCR_PAGES`, default 10). If you see
"no working vision model", set `GROQ_VISION_MODEL` in `backend/.env` to a vision model listed at
https://console.groq.com/docs/vision . Old `.doc` files are not supported - save them as `.docx` first.

## Accounts (sign up / sign in)
The app now opens on a **Sign in / Create account** page. Each account has its own private documents, question memory,
question papers and progress (stored in `backend/database/users/<id>/`). Accounts are kept in `backend/database/users.db`;
passwords are stored only as salted PBKDF2 hashes and login tokens last 14 days.
* The **first account you create inherits** any documents/progress that existed before accounts were added.
* Optional: set `AUTH_SECRET` in `backend/.env` (any long random text) so tokens stay valid if you move the project.
* Repeated wrong passwords are blocked for 10 minutes. There is no "forgot password" email yet.

## Chat: topic-wise summaries
"Summarize topic-wise from the document" (or any message containing "summarize" / "topic-wise") now reads the WHOLE document
section by section and writes a detailed summary: every topic gets a heading, a full paragraph and key points.
Ask for a "short summary" / "brief summary" if you want the quick version instead.

## Match the following (new)
The Generate page now also makes **match-the-following** exercises (Column A ↔ Column B). Pick the answers from dropdowns,
tap **Check answers**, or **Show answers**. Column B is shuffled, and repeats are blocked like every other question type.

## Deploying / getting a link
See **DEPLOYMENT.md** (instant tunnel link from your PC, Render, or your own server). `share_locally.bat` builds the website and
runs everything on http://localhost:8000.
