"""Read text out of every kind of study file.

Supported: PDF (text AND scanned), DOCX, PPTX, TXT, MD, and images (PNG/JPG/WEBP/BMP).
Images and scanned PDF pages are read with a vision model (OCR + diagram description).
"""
import os

import pdfplumber

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
TEXT_EXTS = {".txt", ".md"}
SUPPORTED_EXTS = {".pdf", ".docx", ".pptx"} | TEXT_EXTS | IMAGE_EXTS
SUPPORTED_LABEL = "PDF, DOCX, PPTX, TXT, MD, PNG, JPG, WEBP"

MAX_OCR_PAGES = int(os.getenv("MAX_OCR_PAGES", 10))   # scanned-PDF pages we will read with vision


def load_pdf(file_path: str) -> str:
    text = ""
    scanned_pages = []
    try:
        with pdfplumber.open(file_path) as pdf:
            for i, page in enumerate(pdf.pages):
                page_text = page.extract_text()
                if page_text and page_text.strip():
                    text += page_text + "\n"
                else:
                    scanned_pages.append(i)

            # No / almost no text layer -> it is a scanned PDF. Read the pages with the vision model.
            if scanned_pages and (len(scanned_pages) >= len(pdf.pages) / 2 or len(text.strip()) < 200):
                from rag.vision import pil_to_b64, OCR_PROMPT
                from agents.llm import call_vision
                parts = []
                for i in scanned_pages[:MAX_OCR_PAGES]:
                    try:
                        img = pdf.pages[i].to_image(resolution=130).original
                        out = call_vision(OCR_PROMPT, [pil_to_b64(img)], max_tokens=2000)
                        if not out.startswith("Error calling AI"):
                            parts.append(f"[Page {i + 1}]\n{out.strip()}")
                        else:
                            print(f"[loader] OCR page {i + 1} failed: {out[:200]}")
                    except Exception as e:
                        print(f"[loader] OCR page {i + 1} error: {e}")
                if parts:
                    text = (text + "\n" + "\n\n".join(parts)).strip()
    except Exception as e:
        print(f"PDF extraction error: {e}")
    return text


def load_text(file_path: str) -> str:
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def load_docx(file_path: str) -> str:
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    doc = Document(file_path)
    out = []
    for child in doc.element.body.iterchildren():      # keeps paragraphs and tables in reading order
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            para = Paragraph(child, doc)
            t = para.text.strip()
            if t:
                style = (para.style.name or "") if para.style is not None else ""
                if style.lower().startswith("heading") or style.lower() == "title":
                    t = f"## {t}"
                out.append(t)
        elif tag == "tbl":
            table = Table(child, doc)
            for row in table.rows:
                cells = []
                for c in row.cells:
                    ct = c.text.strip().replace("\n", " ")
                    if ct and (not cells or cells[-1] != ct):   # merged cells repeat their text
                        cells.append(ct)
                if cells:
                    out.append(" | ".join(cells))
    return "\n".join(out)


def load_pptx(file_path: str) -> str:
    from pptx import Presentation

    prs = Presentation(file_path)
    out = []
    for n, slide in enumerate(prs.slides, 1):
        out.append(f"Slide {n}:")
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
                for p in shape.text_frame.paragraphs:
                    t = "".join(r.text for r in p.runs).strip()
                    if t:
                        out.append(t)
            if getattr(shape, "has_table", False) and shape.has_table:
                for row in shape.table.rows:
                    cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if cells:
                        out.append(" | ".join(cells))
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                out.append(f"Notes: {notes}")
    return "\n".join(out)


def load_image(file_path: str) -> str:
    from rag.vision import image_file_to_text
    return image_file_to_text(file_path)          # raises RuntimeError if the vision call fails


def load_document(file_path: str) -> str:
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".pdf":
        return load_pdf(file_path)
    if ext == ".docx":
        return load_docx(file_path)
    if ext == ".pptx":
        return load_pptx(file_path)
    if ext in IMAGE_EXTS:
        return load_image(file_path)
    return load_text(file_path)
