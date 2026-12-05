"""Remembers every question already generated, so the app never repeats itself.

Used in two ways:
  1. recent()        -> a 'do NOT repeat these' list that is put into the AI prompt
  2. is_duplicate()  -> a safety net in code that throws away any repeat the AI still produces
"""
import json
import os
import re

HISTORY_FILE = None      # tests may set a path; normally each user has their own file (see auth.user_path)


def _file() -> str:
    if HISTORY_FILE:
        return HISTORY_FILE
    from auth import user_path
    return user_path("history.json")
MAX_PER_KIND = 400

_STOP = set("""a an the of in on at to for from by with and or is are was were be been being this that these those
it its as into about which who whom whose what when where why how do does did can could should would will shall
may might must not no yes than then there their they them he she his her you your we our i me my also such
""".split())
_SPLIT = re.compile(r"[\s\.,;:!?\(\)\[\]\{\}\"'“”‘’`\-_/\\|<>=+*]+")


def _tokens(text: str) -> set:
    return {w for w in _SPLIT.split((text or "").lower()) if (len(w) > 1 or w.isdigit()) and w not in _STOP}


def _load() -> dict:
    try:
        with open(_file(), "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save(data: dict):
    path = _file()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)


def similar(a: str, b: str) -> bool:
    """True when two questions are basically the same question."""
    ta, tb = _tokens(a), _tokens(b)
    if not ta or not tb:
        return (a or "").strip().lower() == (b or "").strip().lower()
    inter = len(ta & tb)
    jaccard = inter / len(ta | tb)
    overlap = inter / min(len(ta), len(tb))
    return jaccard >= 0.6 or (min(len(ta), len(tb)) >= 4 and overlap >= 0.85)


def _entries(kind: str, scope: str) -> list:
    return [e for e in _load().get(kind, []) if e.get("scope") == scope]


def recent(kind: str, scope: str, limit: int = 25) -> list:
    """Most recent questions of this kind for this material (newest last)."""
    return [e["q"] for e in _entries(kind, scope)][-limit:]


def is_duplicate(text: str, kind: str, scope: str, extra: list = None) -> bool:
    pool = [e["q"] for e in _entries(kind, scope)] + list(extra or [])
    return any(similar(text, q) for q in pool)


def record(kind: str, scope: str, texts: list):
    texts = [t for t in texts if t and t.strip()]
    if not texts:
        return
    data = _load()
    lst = data.get(kind, [])
    lst.extend({"q": t.strip(), "scope": scope} for t in texts)
    data[kind] = lst[-MAX_PER_KIND:]
    _save(data)


def counts() -> dict:
    return {k: len(v) for k, v in _load().items()}


def clear():
    _save({})
