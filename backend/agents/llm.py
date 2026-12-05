import os
import re
import time
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

# Models are tried in this order. If one fails, the next one is used.
# To force a model, add  GROQ_MODEL=...  to backend/.env
_preferred = os.getenv("GROQ_MODEL")
MODELS = list(dict.fromkeys(m for m in [
    _preferred, "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"
] if m))

# Groq's FREE tier allows ~8000 tokens per minute PER MODEL, counting
# (prompt + the max reply size we ask for).  We stay under it with a safety margin.
# If you upgrade your Groq plan, you can raise this in .env:  GROQ_TPM_LIMIT=20000
TPM_LIMIT = int(os.getenv("GROQ_TPM_LIMIT", "7000"))
CHARS_PER_TOKEN = 3          # conservative estimate (real English is ~4)

_client = None


def get_client():
    global _client
    if _client is None:
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise ValueError("GROQ_API_KEY not found in backend/.env file")
        _client = Groq(api_key=api_key)
    return _client


def _est(text: str) -> int:
    return len(text) // CHARS_PER_TOKEN + 1


def _shrink(prompt: str, max_chars: int, keep_tail: int = 2200) -> str:
    """Cut the middle of an over-long prompt, keeping the start and the end (instructions)."""
    if len(prompt) <= max_chars:
        return prompt
    keep_tail = min(keep_tail, max_chars // 2)
    head = max(200, max_chars - keep_tail)
    return prompt[:head] + "\n...[trimmed to fit]...\n" + prompt[-keep_tail:]


def _build(system: str, prompt: str, max_tokens: int, limit: int):
    """Return (prompt, reply_budget) so that prompt + reply stays inside `limit` tokens."""
    want_out = max_tokens + 400                 # + room for the model's short 'thinking'
    reserve = min(want_out, 1500)               # always keep at least this much for the reply
    max_in = limit - reserve
    p = prompt
    if _est(system) + _est(p) > max_in:
        p = _shrink(p, max(1200, (max_in - _est(system)) * CHARS_PER_TOKEN))
    est_in = _est(system) + _est(p)
    out = max(400, min(want_out, limit - est_in))
    return p, out


def _wait_seconds(err: str):
    m = re.search(r"try again in\s+(?:(\d+)m)?\s*([\d.]+)\s*(ms|s)", err)
    if not m:
        return None
    mins = int(m.group(1) or 0)
    secs = float(m.group(2)) / (1000 if m.group(3) == "ms" else 1)
    return mins * 60 + secs


def call_llm(prompt: str, system: str = "", max_tokens: int = 2048) -> str:
    try:
        client = get_client()
    except Exception as e:
        return f"Error calling AI: {e}"

    last_error = "unknown error"
    for model in MODELS:
        limit = TPM_LIMIT
        for attempt in range(3):
            p, out = _build(system, prompt, max_tokens, limit)
            messages = []
            if system:
                messages.append({"role": "system", "content": system})
            messages.append({"role": "user", "content": p})
            try:
                kwargs = dict(model=model, messages=messages, max_tokens=out, temperature=0.3)
                if "gpt-oss" in model:
                    kwargs["reasoning_effort"] = "low"
                response = client.chat.completions.create(**kwargs)
                text = response.choices[0].message.content
                if text and text.strip():
                    return text
                last_error = f"{model} returned an empty answer"
                break
            except Exception as e:
                err = str(e)
                last_error = err
                print(f"[llm] {model} (try {attempt + 1}) failed: {err[:300]}")

                if "401" in err or "invalid_api_key" in err:
                    return f"Error calling AI: {err}"          # wrong key: no point retrying

                if "model_not_found" in err or "does not exist" in err:
                    break                                       # try the next model

                # "Request too large ... Limit 8000, Requested 9084": shrink to the real limit
                m = re.search(r"Limit (\d+), Requested (\d+)", err)
                if m and ("413" in err or "too large" in err.lower()):
                    limit = int(int(m.group(1)) * 0.85)
                    continue

                # per-minute limit already used up: wait a little, then retry
                if "429" in err or "rate_limit" in err:
                    wait = _wait_seconds(err)
                    if wait is not None and wait > 25:
                        break                                   # e.g. daily limit: use another model
                    time.sleep(min((wait or 12) + 1, 25))
                    continue
                break
    return f"Error calling AI: {last_error}"


# ───────────────────────── Vision (images) ─────────────────────────
# Used for: reading uploaded images, scanned PDFs, and generating questions from pictures.
# Groq retires vision models from time to time. To force a model add to backend/.env:
#   GROQ_VISION_MODEL=qwen/qwen3.8-27b
# (current list: https://console.groq.com/docs/vision)
VISION_MODELS = list(dict.fromkeys(m for m in [
    os.getenv("GROQ_VISION_MODEL"),
    "qwen/qwen3.8-27b",
    "meta-llama/llama-4-scout-17b-16e-instruct",      # older - kept in case your account still has it
    "meta-llama/llama-4-maverick-17b-128e-instruct",
] if m))

# Qwen can "think" before answering, which would eat the reply budget. We ask it not to;
# if Groq rejects that setting we retry without it.
_VISION_EXTRAS = ({"reasoning_effort": "none"}, {})


def _strip_think(text: str) -> str:
    return re.sub(r"<think>.*?</think>", "", text or "", flags=re.S).strip()


def call_vision(prompt: str, images_b64: list, system: str = "",
                max_tokens: int = 1800, mime: str = "image/jpeg") -> str:
    """Send a prompt + one or more base64 images to a vision model. Returns text, or 'Error calling AI: ...'"""
    try:
        client = get_client()
    except Exception as e:
        return f"Error calling AI: {e}"

    content = [{"type": "text", "text": prompt}]
    for b64 in images_b64:
        content.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": content})

    last_error = "unknown error"
    tried = []
    for model in VISION_MODELS:
        extra_idx = 0
        attempt = 0
        while attempt < 4:
            attempt += 1
            try:
                response = client.chat.completions.create(
                    model=model, messages=messages, max_tokens=max_tokens + 1500,
                    temperature=0.2, **_VISION_EXTRAS[extra_idx])
                text = _strip_think(response.choices[0].message.content)
                if text:
                    return text
                last_error = f"{model} returned an empty answer"
                break
            except Exception as e:
                err = str(e)
                last_error = err
                print(f"[vision] {model} (try {attempt}) failed: {err[:300]}")
                if "401" in err or "invalid_api_key" in err:
                    return f"Error calling AI: {err}"
                if "reasoning" in err.lower() and extra_idx < len(_VISION_EXTRAS) - 1:
                    extra_idx += 1                          # this model rejects the reasoning setting -> retry without it
                    attempt -= 1
                    continue
                if any(k in err for k in ("model_not_found", "does not exist", "decommissioned",
                                          "no access", "do not have access")):
                    tried.append(model)
                    break                                   # try the next vision model
                if "429" in err or "rate_limit" in err:
                    wait = _wait_seconds(err)
                    if wait is not None and wait > 25:
                        break
                    time.sleep(min((wait or 12) + 1, 25))
                    continue
                break
    return (f"Error calling AI: no working vision model (tried: {', '.join(VISION_MODELS)}). "
            f"Last error: {last_error[:300]}. Add GROQ_VISION_MODEL=<model> to backend/.env using a vision "
            f"model from console.groq.com/docs/vision")
