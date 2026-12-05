# ── 1) build the website ─────────────────────────────────────────────
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ── 2) the app: API + website on ONE address ─────────────────────────
FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 \
    ANONYMIZED_TELEMETRY=False \
    EMBEDDINGS=onnx \
    SERVE_FRONTEND=1 \
    DATA_DIR=/data
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*
COPY backend/requirements-prod.txt .
RUN pip install --no-cache-dir -r requirements-prod.txt
# download the small embedding model now, so the first visitor does not wait (safe to skip if it fails)
RUN python -c "from chromadb.utils import embedding_functions as e; e.DefaultEmbeddingFunction()(['warm up'])" || true
COPY backend/ .
COPY --from=web /web/dist ./static
RUN mkdir -p /data
EXPOSE 8000
# ONE worker on purpose: the database and search index are files, and login throttling lives in memory
CMD ["sh", "-c", "uvicorn main:site --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*' --timeout-keep-alive 75"]
