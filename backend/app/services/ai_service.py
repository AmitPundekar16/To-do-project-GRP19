
import json
import os
import time

from dotenv import load_dotenv
from google import genai

load_dotenv()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


def build_prompt(goal: str, hours_per_day: float) -> str:
    return f"""Goal: {goal}
Time available: {hours_per_day} hour(s) per day.
Create a realistic roadmap with 4 milestones and 3 short tasks under each milestone.
Keep every title under 8 words.
Reply with ONLY valid JSON, no extra text, in exactly this shape:
{{"milestones": [{{"title": "...", "weeks": "1-2", "tasks": [{{"title": "...", "priority": "low|medium|high"}}]}}]}}"""


def parse_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("```", 2)[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


def ask_gemini(prompt: str):
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is missing from backend/.env")

    client = genai.Client(api_key=api_key)
    start = time.time()

    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
        config={"response_mime_type": "application/json"}
    )

    return response.text, GEMINI_MODEL, time.time() - start


def generate_plan(goal: str, hours_per_day: float, provider: str = "gemini") -> dict:
    text, model, seconds = ask_gemini(
        build_prompt(goal, hours_per_day)
    )

    plan = parse_json(text)
    plan["provider"] = "Gemini"
    plan["model"] = model
    plan["seconds"] = round(seconds, 2)

    return plan
