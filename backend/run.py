import os
import uvicorn

if __name__ == "__main__":
    # `main:site` = the API (and, when SERVE_FRONTEND=1, the built website too)
    uvicorn.run("main:site", host="0.0.0.0", port=int(os.getenv("PORT", 8000)),
                reload=os.getenv("RELOAD", "1") == "1")
