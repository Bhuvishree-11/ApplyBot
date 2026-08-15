"""
ApplyBot backend -- FastAPI wrapper around agent.py.

Run with: uvicorn main:app --reload --port 8000

Keeps the Gemini API key server-side (never sent to the browser) and
exposes a single endpoint the React frontend calls.
"""

# after
import os
import io
import asyncio
import pdfplumber
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel

from agent import run_agent

app = FastAPI(title="ApplyBot API")

AGENT_TIMEOUT_SECONDS = 110  # Gemini + web search can take a while; fail cleanly past this

def is_gemini_quota_error(exc: Exception) -> bool:
    """Return True when Gemini reports a rate-limit or quota error."""

    status_code = getattr(exc, "status_code", None)

    if status_code == 429:
        return True

    message = str(exc).lower()

    quota_keywords = (
        "resource_exhausted",
        "quota exceeded",
        "quota_exceeded",
        "rate_limit_exceeded",
        "too many requests",
    )

    return any(keyword in message for keyword in quota_keywords)

@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"Unexpected server error: {exc}"},
    )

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


MAX_RESUME_FILE_BYTES = 8 * 1024 * 1024  # 8 MB


def extract_pdf_text(file_bytes: bytes) -> str:
    try:
        with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
            return "\n".join(page.extract_text() or "" for page in pdf.pages)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Couldn't read that PDF ({e}). Try a different file or paste the resume text instead.",
        )


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "gemini_key_set": bool(os.environ.get("GEMINI_API_KEY")),
        "tavily_key_set": bool(os.environ.get("TAVILY_API_KEY")),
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
        if len(raw) > MAX_RESUME_FILE_BYTES:
            raise HTTPException(
                status_code=400,
                detail="That PDF is too large (max 8MB). Try a smaller file or paste the text instead.",
            )
        text = extract_pdf_text(raw).strip()
        if not text:
            raise HTTPException(
                status_code=400,
                detail="Couldn't find any text in that PDF -- it may be a scanned image. "
                        "Paste your resume text directly instead.",
            )

    if not text or not job_description.strip():
        raise HTTPException(
            status_code=400,
            detail="Both a resume and a job description are required.",
        )

    try:
        result = await asyncio.wait_for(
            run_in_threadpool(run_agent, text, job_description),
            timeout=AGENT_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=504,
            detail="The agent took too long to respond. Please try again -- "
                    "this can happen on the first request after the server has been idle.",
        )
        except Exception as e:
        if is_gemini_quota_error(e):
            raise HTTPException(
                status_code=429,
                detail={
                    "code": "AI_QUOTA_EXCEEDED",
                    "message": (
                        "ApplyBot's AI usage limit has been reached. "
                        "Please try again later."
                    ),
                },
                headers={"Retry-After": "60"},
            )

        # Don't expose internal exception details to users.
        print(f"Agent error: {e}")

        raise HTTPException(
            status_code=500,
            detail={
                "code": "AGENT_ERROR",
                "message": "Something went wrong while running ApplyBot.",
            },
        )
    return result