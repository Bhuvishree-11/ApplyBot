# ApplyBot (React + FastAPI version)

Same agent as the Streamlit build, now split into a proper client/server
setup: a FastAPI backend (keeps your Gemini key server-side) and a React
frontend.

```
backend/    FastAPI app wrapping agent.py -- POST /api/apply
frontend/   Vite + React UI, calls the backend over HTTP
```

## Why split it this way

A browser can't safely hold your `GEMINI_API_KEY` -- anything in frontend
JS is visible to anyone who opens dev tools. The backend is the only thing
that talks to Gemini; the frontend just sends the resume + job description
and displays whatever JSON comes back.

## Run the backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
pip install -r requirements.txt
$env:GEMINI_API_KEY="your-key-here"     # PowerShell
uvicorn main:app --reload --port 8000
```

Check it's alive: open http://localhost:8000/api/health -- should show
`{"ok": true, "gemini_key_set": true}`.

## Run the frontend

In a **second** terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 -- the page calls `http://localhost:8000` for
the agent, so the backend needs to already be running.

## Notes

- `frontend/src/components/PixelBlastBackground.jsx` is a hand-built Canvas
  re-implementation of a pixel/ripple animated background -- not the
  original React/Three.js `PixelBlast` component (that needs WebGL and a
  different rendering pipeline), but the same visual idea in plain Canvas 2D.
- Web search in `backend/agent.py` is stubbed. Sign up for a free Tavily key
  and replace the stub in `web_search()` to make company research real.
- CORS in `backend/main.py` is currently locked to `localhost:5173`
  (Vite's default dev port). Update `allow_origins` before deploying either
  side anywhere else.
