"""Tolerant JSON extraction for AI answers.
Handles: ```json fences, extra text around the JSON, raw newlines/tabs inside strings,
invalid backslashes (common with code), trailing commas, and answers cut off mid-way.
"""
import json
import re


def _fix_escapes(s: str) -> str:
    # turn invalid escapes like \* or \0 into \\* and \\0
    return re.sub(r'\\(?!["\\/bfnrtu])', r'\\\\', s)


def _fix_commas(s: str) -> str:
    return re.sub(r',\s*([\]}])', r'\1', s)


def _try_load(s: str):
    fixes = (
        lambda x: x,
        _fix_escapes,
        _fix_commas,
        lambda x: _fix_commas(_fix_escapes(x)),
    )
    for fix in fixes:
        try:
            return json.loads(fix(s), strict=False)   # strict=False allows raw newlines in strings
        except Exception:
            continue
    return None


def extract_json(text: str, kind: str = "array"):
    """kind = 'array' or 'object'. Returns a list/dict, or None if nothing usable."""
    if not text:
        return None
    t = text.strip()
    t = re.sub(r"^```(?:json)?\s*", "", t, flags=re.I)
    t = re.sub(r"\s*```\s*$", "", t)

    open_c, close_c = ("[", "]") if kind == "array" else ("{", "}")
    start = t.find(open_c)
    if start == -1:
        return None

    candidates = []
    end = t.rfind(close_c)
    if end > start:
        candidates.append(t[start:end + 1])
    if kind == "array":
        # answer was cut off: keep every complete {...} item and close the array
        last_obj = t.rfind("}")
        if last_obj > start:
            candidates.append(t[start:last_obj + 1] + "]")

    for c in candidates:
        data = _try_load(c)
        if kind == "array" and isinstance(data, list):
            return data
        if kind == "object" and isinstance(data, dict):
            return data
    return None
