import json
import os
import time
from dotenv import load_dotenv
from google import genai
from openai import OpenAI

load_dotenv()

GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.8-flash"]
GROQ_MODEL = "openai/gpt-oss-20b"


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
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text)


def ask_gemini(prompt: str):
    client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    last_error = None
    for model in GEMINI_MODELS:
        try:
            start = time.time()
            r = client.models.generate_content(
                model=model, contents=prompt,
                config={"response_mime_type": "application/json"})
            return r.text, model, time.time() - start
        except Exception as e:
            last_error = e
    raise last_error


def ask_groq(prompt: str):
    client = OpenAI(api_key=os.getenv("GROQ_API_KEY"),
                    base_url="https://api.groq.com/openai/v1")
    start = time.time()
    r = client.chat.completions.create(
        model=GROQ_MODEL, messages=[{"role": "user", "content": prompt}])
    return r.choices[0].message.content, GROQ_MODEL, time.time() - start


def generate_plan(goal: str, hours_per_day: float, provider: str = "gemini") -> dict:
    prompt = build_prompt(goal, hours_per_day)
    ask = ask_groq if provider == "groq" else ask_gemini
    text, model, seconds = ask(prompt)
    plan = parse_json(text)
    plan["provider"] = "Groq" if provider == "groq" else "Gemini"
    plan["model"] = model
    plan["seconds"] = round(seconds, 2)
    return plan