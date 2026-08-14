"""
ApplyBot agent logic (Gemini). Same as the Streamlit version -- kept
identical so behavior doesn't drift between the two frontends.
"""

import os
import json
from google import genai
from google.genai import types

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))

MODEL_NAME = "gemini-3.6-flash"

def web_search(query: str) -> str:
    """Search the web for current information about a company -- recent news,
    mission/values, products, or culture. Use this to find up-to-date, specific
    facts to make a job application feel researched rather than generic.

    Args:
        query: The search query, e.g. "Acme Corp recent news 2026"

    Returns:
        A JSON string of search results.
    """
    try:
        results = tavily_client.search(query, max_results=5)
        return json.dumps({
            "query": query,
            "results": [
                {"title": r.get("title", ""), "snippet": r.get("content", "")}
                for r in results.get("results", [])
            ]
        })
    except Exception as e:
        return json.dumps({"query": query, "results": [], "error": str(e)})


def web_search(query: str) -> str:
    """Search the web for current information about a company -- recent news,
    mission/values, products, or culture. Use this to find up-to-date, specific
    facts to make a job application feel researched rather than generic.

    Args:
        query: The search query, e.g. "Acme Corp recent news 2026"

    Returns:
        A JSON string of search results.
    """
    try:
        results = tavily_client.search(query, max_results=5)
        return json.dumps({
            "query": query,
            "results": [
                {"title": r.get("title", ""), "snippet": r.get("content", "")}
                for r in results.get("results", [])
            ]
        })
    except Exception as e:
        return json.dumps({"query": query, "results": [], "error": str(e)})


SYSTEM_PROMPT = """You are a career-application agent. Given a candidate's \
resume and a job description, you help them apply well.

Your job, in order:
1. Identify the company name from the job description.
2. Use the web_search tool at least once to find current, specific info \
about the company (recent news, products, mission) -- don't skip this, \
generic cover letters are weak.
3. Compare the resume against the job description to find genuine overlaps \
and honest gaps (don't fabricate experience the candidate doesn't have).
4. Once you have what you need, respond with a final JSON object (no other \
text, no markdown fences) with exactly these keys:
   - "cover_letter": a tailored, specific, non-generic cover letter (3-4 short paragraphs)
   - "matches": a list of strings, genuine resume-to-JD matches
   - "gaps": a list of strings, honest gaps between resume and JD
   - "interview_questions": a list of 5-7 likely interview questions with a \
one-line suggested talking point for each, as objects {"question": ..., "talking_point": ...}

Do not include the JSON inside markdown code fences. Output raw JSON only \
for your final answer.
"""


def run_agent(resume_text: str, job_description: str) -> dict:
    prompt = (
        f"RESUME:\n{resume_text}\n\n"
        f"JOB DESCRIPTION:\n{job_description}\n\n"
        "Research the company and produce the final JSON output as instructed."
    )

    chat = client.chats.create(
        model=MODEL_NAME,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            tools=[web_search],
        ),
    )
    response = chat.send_message(prompt)
    return _parse_final_json(response.text)


def _parse_final_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw_output": text, "parse_error": True}
