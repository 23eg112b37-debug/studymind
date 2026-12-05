"""Image helpers: shrink an image, then let a vision model read it (OCR + describe diagrams)."""
import base64
import io

from PIL import Image, ImageOps

from agents.llm import call_vision

OCR_PROMPT = (
    "You are helping a student study from this image (it may be a textbook page, handwritten notes, "
    "a slide, a diagram, a chart, a table, or a question paper).\n"
    "1. Transcribe ALL readable text exactly, keeping headings, numbering and bullet structure.\n"
    "2. For every diagram, chart, table, figure, formula or map, describe it in clear detail "
    "(labels, values, relationships, what it shows) so someone could study from your description.\n"
    "3. If the image is a photo of an object/scene with no text, explain what it shows and the "
    "educational concepts related to it.\n"
    "Output plain text only. No preamble."
)


def prepare_image(data: bytes, max_side: int = 1600) -> str:
    """Return a base64 JPEG (<~3.5 MB) so it is safe to send to the vision API."""
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        img = bg
    else:
        img = img.convert("RGB")
    img.thumbnail((max_side, max_side))
    for quality in (85, 70, 55):
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        if buf.tell() < 3_500_000:
            break
    return base64.b64encode(buf.getvalue()).decode()


def pil_to_b64(img: Image.Image, max_side: int = 1600) -> str:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="PNG")
    return prepare_image(buf.getvalue(), max_side)


def image_bytes_to_text(data: bytes) -> str:
    """OCR + description of one image. Raises RuntimeError on API failure."""
    b64 = prepare_image(data)
    out = call_vision(OCR_PROMPT, [b64], max_tokens=2000)
    if out.startswith("Error calling AI"):
        raise RuntimeError(out)
    return out.strip()


def image_file_to_text(path: str) -> str:
    with open(path, "rb") as f:
        return image_bytes_to_text(f.read())
