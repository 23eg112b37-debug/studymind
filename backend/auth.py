"""Accounts: sign up / log in, password hashing, signed tokens, and per-user data folders.

* Passwords are never stored - only a salted PBKDF2-SHA256 hash.
* After login the browser gets a signed token (valid 14 days) and sends it with every request.
* Every user has their own documents, vector index, papers, question memory and progress.
* Uses only Python's standard library (sqlite3, hashlib, hmac) - nothing extra to install.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sqlite3
import threading
import time
from contextvars import ContextVar

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

BASE = os.path.dirname(__file__)
DB_DIR = os.getenv("DATA_DIR", "").strip() or os.path.join(BASE, "database")   # set DATA_DIR to a persistent disk when deployed
DB_PATH = os.path.join(DB_DIR, "users.db")
USERS_ROOT = os.path.join(DB_DIR, "users")
TOKEN_DAYS = 14
PBKDF2_ROUNDS = 200_000

_uid: ContextVar = ContextVar("uid", default=None)
_lock = threading.Lock()
_secret_cache = None


# ───────────────────────── secret / database ─────────────────────────
def _secret() -> bytes:
    """Signing key: AUTH_SECRET from .env, otherwise a random one that is created once and saved."""
    global _secret_cache
    if _secret_cache:
        return _secret_cache
    env = os.getenv("AUTH_SECRET", "").strip()
    if env:
        _secret_cache = env.encode()
    else:
        path = os.path.join(DB_DIR, ".auth_secret")
        os.makedirs(DB_DIR, exist_ok=True)
        if not os.path.exists(path):
            with open(path, "w") as f:
                f.write(secrets.token_hex(32))
        with open(path) as f:
            _secret_cache = f.read().strip().encode()
    return _secret_cache


def _db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("""CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
    return con


# ───────────────────────── passwords & tokens ─────────────────────────
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ROUNDS)
    return f"pbkdf2${PBKDF2_ROUNDS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, rounds, salt_hex, hash_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(rounds))
        return hmac.compare_digest(digest.hex(), hash_hex)
    except Exception:
        return False


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def make_token(uid: int) -> str:
    payload = _b64(json.dumps({"uid": uid, "exp": int(time.time()) + TOKEN_DAYS * 86400}).encode())
    sig = _b64(hmac.new(_secret(), payload.encode(), hashlib.sha256).digest())
    return f"{payload}.{sig}"


def read_token(token: str):
    """Returns the user id, or None if the token is missing, forged or expired."""
    try:
        payload, sig = token.split(".")
        expected = _b64(hmac.new(_secret(), payload.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(_unb64(payload))
        if data["exp"] < time.time():
            return None
        return int(data["uid"])
    except Exception:
        return None


# ───────────────────────── users ─────────────────────────
def get_user(uid: int):
    with _db() as con:
        row = con.execute("SELECT id, name, email FROM users WHERE id = ?", (uid,)).fetchone()
    return dict(row) if row else None


def _public(user: dict) -> dict:
    return {"id": user["id"], "name": user["name"], "email": user["email"]}


# ───────────────────────── who is asking? (set per request) ─────────────────────────
def current_uid():
    return _uid.get()


def set_uid(uid):
    return _uid.set(uid)


def reset_uid(token):
    _uid.reset(token)


_LEGACY = {   # where data lived before accounts existed (used only if nobody is signed in, and to migrate user 1)
    "uploads":      os.path.join(BASE, "uploads"),
    "papers":       os.path.join(DB_DIR, "papers"),
    "texts":        os.path.join(DB_DIR, "texts"),
    "analytics.json": os.path.join(DB_DIR, "analytics.json"),
    "history.json": os.path.join(DB_DIR, "question_history.json"),
}
_prepared = set()


def _prepare_user_root(uid: int):
    """Create the user's folder. The very first account inherits the data from before accounts existed."""
    root = os.path.join(USERS_ROOT, str(uid))
    with _lock:
        if uid in _prepared and os.path.isdir(root):
            return root
        fresh = not os.path.isdir(root)
        os.makedirs(root, exist_ok=True)
        if fresh and uid == 1:
            for kind, old in _LEGACY.items():
                new = os.path.join(root, kind)
                try:
                    if os.path.isdir(old) and os.listdir(old):
                        shutil.copytree(old, new, dirs_exist_ok=True)
                    elif os.path.isfile(old):
                        shutil.copy2(old, new)
                except Exception as e:
                    print(f"[auth] could not migrate {old}: {e}")
        _prepared.add(uid)
    return root


def user_path(kind: str) -> str:
    """Path of this user's data. kind: uploads | papers | texts (folders) or analytics.json | history.json (files)."""
    uid = current_uid()
    is_file = kind.endswith(".json")
    if uid is None:
        path = _LEGACY[kind]
    else:
        path = os.path.join(_prepare_user_root(uid), kind)
    os.makedirs(os.path.dirname(path) if is_file else path, exist_ok=True)
    return path


# ───────────────────────── routes ─────────────────────────
router = APIRouter(prefix="/auth", tags=["auth"])
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_fails: dict = {}


class SignupReq(BaseModel):
    name: str
    email: str
    password: str


class LoginReq(BaseModel):
    email: str
    password: str


def _throttle_check(email: str):
    now = time.time()
    recent = [t for t in _fails.get(email, []) if now - t < 600]
    _fails[email] = recent
    if len(recent) >= 6:
        raise HTTPException(429, "Too many failed attempts. Please wait 10 minutes and try again.")


@router.post("/signup")
def signup(req: SignupReq):
    name, email = req.name.strip(), req.email.strip().lower()
    if not (1 <= len(name) <= 60):
        raise HTTPException(400, "Please enter your name.")
    if not EMAIL_RE.match(email) or len(email) > 120:
        raise HTTPException(400, "Please enter a valid email address.")
    if len(req.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters.")
    if len(req.password) > 200:
        raise HTTPException(400, "Password is too long.")
    try:
        with _db() as con:
            cur = con.execute("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                              (name, email, hash_password(req.password)))
            uid = cur.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(409, "An account with this email already exists. Please sign in.")
    return {"token": make_token(uid), "user": {"id": uid, "name": name, "email": email}}


@router.post("/login")
def login(req: LoginReq):
    email = req.email.strip().lower()
    _throttle_check(email)
    with _db() as con:
        row = con.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not verify_password(req.password, row["password_hash"]):
        _fails.setdefault(email, []).append(time.time())
        raise HTTPException(401, "Incorrect email or password.")
    _fails.pop(email, None)
    return {"token": make_token(row["id"]), "user": _public(dict(row))}


@router.get("/me")
def me():
    user = get_user(current_uid()) if current_uid() else None
    if not user:
        raise HTTPException(401, "Please sign in to continue.")
    return {"user": _public(user)}


# ───────────────────────── middleware: every other route needs a valid token ─────────────────────────
PUBLIC_PATHS = {"/auth/signup", "/auth/login", "/health", "/docs", "/openapi.json", "/redoc"}


async def auth_middleware(request, call_next):
    path = request.scope.get("path", "")
    root = request.scope.get("root_path", "")            # "/api" when deployed behind the website
    if root and path.startswith(root + "/"):
        path = path[len(root):]
    if request.method == "OPTIONS" or path in PUBLIC_PATHS:
        return await call_next(request)
    header = request.headers.get("authorization", "")
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""
    uid = read_token(token) if token else None
    if uid is None or get_user(uid) is None:
        return JSONResponse({"detail": "Please sign in to continue."}, status_code=401)
    ctx = set_uid(uid)
    try:
        return await call_next(request)
    finally:
        reset_uid(ctx)
