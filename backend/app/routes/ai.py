import io
import json
import os
import re
import time
from datetime import date
from pathlib import Path
from typing import Literal, Optional
from dotenv import load_dotenv
from fastapi import APIRouter, File, HTTPException, UploadFile
from google import genai
from openai import OpenAI
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

router = APIRouter(prefix="/api/ai", tags=["AI"])


class ClarifyInput(BaseModel):
    title: str
    provider: Literal["groq", "gemini"] = "groq"
    due_date: str = ""


class TaskInput(BaseModel):
    title: str
    provider: Literal["groq", "gemini"] = "groq"
    steps: Optional[int] = Field(default=None, ge=2, le=10)
    context: str = ""
    due_date: str = ""


def _call_ai(provider: Literal["groq", "gemini"], system_prompt: str, user_prompt: str) -> str:
    if provider == "gemini":
        key = os.getenv("GEMINI_KEY") or os.getenv("GEMINI_API_KEY")
        if not key:
            raise HTTPException(status_code=500, detail="GEMINI_KEY missing in .env")
        model = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen")
        client = genai.Client(api_key=key)
        last_error: Optional[Exception] = None
        for attempt in range(3):
            try:
                res = client.models.generate_content(
                    model=model,
                    contents=f"{system_prompt}\n\n{user_prompt}",
                )
                text = (res.text or "").strip()
                if text:
                    return text
                last_error = ValueError("Gemini returned an empty response")
            except Exception as e:
                last_error = e
            if attempt < 2:
                time.sleep(0.6 * (attempt + 1))
        raise HTTPException(status_code=502, detail=f"Gemini error: {last_error}")

    key = os.getenv("GROQ_KEY")
    if not key:
        raise HTTPException(status_code=500, detail="GROQ_KEY missing in .env")
    try:
        client = OpenAI(api_key=key, base_url="https://api.groq.com/openai/v1")
        res = client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        return res.choices[0].message.content or ""
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Groq error: {e}")


@router.post("/clarify")
def clarify(data: ClarifyInput):
    if not data.title.strip():
        raise HTTPException(status_code=422, detail="Task title cannot be empty")

    system_prompt = (
        "Generate 2 to 3 short clarifying multiple-choice questions to help break down the user's task. "
        "Return ONLY valid JSON array, no markdown or extra text, in this exact format: "
        '[{"question": "...", "options": ["...", "...", "..."]}]'
    )
    raw = _call_ai(
        data.provider,
        system_prompt,
        f"Task: {data.title}" + (f"\nToday: {date.today().isoformat()}\nDue date: {data.due_date}" if data.due_date.strip() else ""),
    )
    match = re.search(r"\[.*\]", raw, re.DOTALL)
    try:
        questions = json.loads(match.group(0) if match else raw)
        if not isinstance(questions, list):
            raise ValueError("Expected list")
        valid = [
            {"question": str(q["question"]), "options": [str(o) for o in q["options"][:4]]}
            for q in questions
            if isinstance(q, dict) and q.get("question") and isinstance(q.get("options"), list) and q["options"]
        ]
        if not valid:
            raise ValueError("No valid questions")
        return {"questions": valid[:3]}
    except Exception:
        return {
            "questions": [
                {"question": "What level of detail do you need?", "options": ["Quick overview", "Step-by-step", "Deep dive"]},
                {"question": "How much time do you have?", "options": ["Under 1 hour", "A few hours", "Several days"]},
            ]
        }


@router.post("/breakdown")
def breakdown(data: TaskInput):
    if not data.title.strip():
        raise HTTPException(status_code=422, detail="Task title cannot be empty")

    step_rule = (
        f"Give exactly {data.steps} short numbered steps to complete this task."
        if data.steps is not None
        else "Choose the natural, average number of short numbered steps needed to finish this task (typically 2-3 for quick tasks, 4-8 for larger or multi-step tasks; do not pad with filler steps)."
    )
    due_note = (
        " First judge whether this is a quick task (doable in a few minutes / one brief sitting) or a longer/multi-session task. "
        "If it is a quick task that can be done in a few minutes, do NOT add any dates, day labels, or multi-day schedules to the steps even though a due date is provided. "
        "Only if it is a longer task, pace and schedule the steps across the days remaining until the due date."
        if data.due_date.strip()
        else " Do NOT add dates or multi-day schedules to the steps."
    )
    system_prompt = f"{step_rule}{due_note} Return only the numbered steps, no extra text."
    parts = [f"Task: {data.title}"]
    if data.due_date.strip():
        parts.append(f"Today's date: {date.today().isoformat()}\nDue date: {data.due_date.strip()}")
    if data.context.strip():
        parts.append(f"Additional context:\n{data.context.strip()}")
    return {"steps": _call_ai(data.provider, system_prompt, "\n\n".join(parts))}


@router.post("/extract-text")
async def extract_text(file: UploadFile = File(...)):
    content = await file.read()
    name = (file.filename or "file").lower()
    if name.endswith(".pdf"):
        try:
            from pypdf import PdfReader
        except ImportError:
            raise HTTPException(status_code=500, detail="pypdf is not installed. Run: pip install pypdf")
        try:
            reader = PdfReader(io.BytesIO(content))
            text = "\n".join(page.extract_text() or "" for page in reader.pages).strip()
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Could not read PDF: {e}")
    else:
        text = content.decode("utf-8", errors="replace").strip()

    if not text:
        raise HTTPException(status_code=400, detail="No readable text found in the uploaded file.")
    return {"filename": file.filename, "text": text[:12000]}
