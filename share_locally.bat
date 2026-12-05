@echo off
REM Builds the website and runs EVERYTHING on http://localhost:8000 (one address), ready for a public tunnel link.
cd /d "%~dp0frontend"
call npm install
call npm run build
cd /d "%~dp0backend"
call venv\Scripts\activate
set SERVE_FRONTEND=1
set RELOAD=0
echo.
echo  Open http://localhost:8000  - keep this window open. In a SECOND window run:
echo      cloudflared tunnel --url http://localhost:8000
echo.
python run.py
