"""
ApplyBot backend -- FastAPI wrapper around agent.py.

Run with: uvicorn main:app --reload --port 8000

Keeps the Gemini API key server-side (never sent to the browser) and
exposes a single endpoint the React frontend calls.
"""

import os
import io
import pdfplumber
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agent import run_agent

app = FastAPI(title="ApplyBot API")

# Allow the local Vite dev server to call this API. Tighten this to your
# actual deployed frontend origin before shipping publicly.
_extra_origins = [
    o.strip() for o in os.environ.get("FRONTEND_ORIGIN", "").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", *_extra_origins],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AgentResult(BaseModel):
    cover_letter: str | None = None
    matches: list[str] | None = None
    gaps: list[str] | None = None
    interview_questions: list[dict] | None = None
    raw_output: str | None = None
    parse_error: bool | None = None


def extract_pdf_text(file_bytes: bytes) -> str:
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        return "\n".join(page.extract_text() or "" for page in pdf.pages)


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "gemini_key_set": bool(os.environ.get("GEMINI_API_KEY")),
    }


@app.post("/api/apply", response_model=AgentResult)
async def apply(
    job_description: str = Form(...),
    resume_text: str = Form(default=""),
    resume_file: UploadFile | None = File(default=None),
):
    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is not set on the backend server.",
        )

    text = resume_text.strip()
    if resume_file is not None and not text:
        raw = await resume_file.read()
        text = extract_pdf_text(raw)

    if not text or not job_description.strip():
        raise HTTPException(
            status_code=400,
            detail="Both a resume and a job description are required.",
        )

    try:
        result = run_agent(text, job_description)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent run failed: {e}")

    return result
