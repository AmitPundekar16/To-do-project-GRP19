# Taskly To-Do

Taskly is a full-stack task manager. Users can register, sign in, and manage their own tasks through a React interface backed by a FastAPI API.

## Features

- Register and sign in with email and password.
- Create, list, edit, complete, and delete tasks.
- Set task descriptions, priorities, and due dates.
- View task counts and completion progress on the dashboard.
- Track overdue tasks, get in-app notifications, and use dark mode.
- Review progress reports, task calendars, and priority/status charts.
- Generate 3 to 5 actionable task suggestions for a goal using Gemini or Groq.
- Use **AI Task Breakdown** (Groq or Gemini) to turn a task into actionable steps, with optional clarifying questions, PDF/text upload, and voice input.
- Retrieve total focus/break time per task and generate daily/weekly time reports (`GET /api/tasks/time-summary`, `GET /api/tasks/{task_id}/time-summary`, `GET /api/reports/time?range=daily|weekly`).
- Keep each user's tasks scoped to their account.
- Admin dashboard for workspace users, tasks, and statistics.

## Technology

- **Frontend:** React, TypeScript, Vite, CSS
- **Backend:** Python, FastAPI, SQLAlchemy
- **Database:** MySQL
- **Authentication:** JWT bearer tokens

## Directory structure

```text
To-do-project-GRP19/
├── backend/
│   ├── app/
│   │   ├── models/          SQLAlchemy models
│   │   ├── routes/          API routes
│   │   ├── schemas/         Request and response schemas
│   │   ├── services/        Authentication and AI services
│   │   ├── database.py      Database connection
│   │   └── main.py          FastAPI application
│   ├── .env.example         Local configuration template
│   └── make_admin.py        Admin utility
├── database/
│   ├── schema.sql           MySQL table definitions
│   ├── seed.sql             Optional sample data
│   └── README.md            Database setup details
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── test-cases.md
│   └── ui-ux/
├── frontend/
│   ├── src/
│   │   ├── components/      Shared React components
│   │   ├── lib/             API client and helpers
│   │   ├── pages/           Application pages
│   │   ├── App.tsx          Main application and navigation
│   │   └── main.tsx         Frontend entry point
│   ├── styles/
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── requirements.txt         Python dependencies
├── README.md
└── README-uiux.md
```

## Local setup on Windows

### Prerequisites

- Python 3.10 or newer
- Node.js and npm
- MySQL Server 8.0, running locally on port 3306
- PowerShell opened at the repository root

### 1. Create the MySQL database

In MySQL Workbench, run this SQL:

```sql
CREATE DATABASE IF NOT EXISTS tododb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Alternatively, create the database from PowerShell if the MySQL command-line client is on your PATH:

```powershell
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS tododb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

From PowerShell at the repository root, create the tables:

```powershell
Get-Content database/schema.sql | mysql -u root -p tododb
```

To load the optional sample data:

```powershell
Get-Content database/seed.sql | mysql -u root -p tododb
```

See [database/README.md](database/README.md) for database details. The optional seed accounts use the demo password `Password123!`.

### 2. Configure and start the backend

Open Terminal 1 at the repository root and run:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ..\requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

In Notepad, edit `backend/.env` (not `.env.example`). Set `DATABASE_URL` to your own MySQL username and password. Add optional AI provider keys only if you plan to use those AI features; see [Environment variables](#environment-variables). Do not enter `.env` lines as terminal commands. Save and close Notepad.

Start the backend from the same terminal:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Keep this terminal open. The API documentation is available at `http://localhost:8000/docs`.

### 3. Install and start the frontend

Open Terminal 2 at the repository root and run:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`. Create an account on the sign-in page or sign in with an existing account. The frontend connects to `http://localhost:8000/api` by default.

To use a different backend address, set `VITE_API_URL` before starting Vite:

```powershell
$env:VITE_API_URL = "http://localhost:8000/api"
npm.cmd run dev
```

## Environment variables

Edit `backend/.env` to configure the backend. Create it from `backend/.env.example` during setup. The `.env` file contains local settings, is ignored by Git, and must never be committed or shared.

The database and authentication settings are required:

```env
DATABASE_URL=mysql+pymysql://root:YOUR_PASSWORD@localhost:3306/tododb
SECRET_KEY=replace-with-a-long-random-value
ACCESS_TOKEN_EXPIRE_MINUTES=1440
```

Replace `root` and `YOUR_PASSWORD` with your MySQL credentials. URL-encode special characters in the password (for example, `@` as `%40`). The built-in JWT secret is for local development only; use a strong private value for deployment.

AI keys are optional. Add the key for each provider you intend to use:

| Feature | Provider | Environment variable |
|---|---|---|
| AI Assistant and Goal Planner | Gemini | `GEMINI_API_KEY` |
| AI Assistant and Goal Planner | Groq | `GROQ_API_KEY` |
| AI Progress Tracker | Gemini | `GEMINI_API_KEY` |
| AI Progress Tracker | Grok (xAI) | `GROK_API_KEY` |

`GROQ_API_KEY` and `GROK_API_KEY` are different keys. Obtain keys from the relevant provider and keep them private. Restart the backend after changing `.env`.

To check whether the backend can read the keys without printing their values, run this from the `backend` folder:

```powershell
.\.venv\Scripts\python.exe -c "from dotenv import load_dotenv; import os; load_dotenv(); print('Gemini:', 'configured' if os.getenv('GEMINI_API_KEY') else 'missing'); print('Groq:', 'configured' if os.getenv('GROQ_API_KEY') else 'missing'); print('Grok:', 'configured' if os.getenv('GROK_API_KEY') else 'missing')"
```

"Configured" confirms only that a value was loaded; test the corresponding feature in the app to verify that the key is valid.

### Troubleshooting

- **MySQL `1045 Access denied`:** Check the username and password in `DATABASE_URL`. Test the login with `mysql -u root -p -h localhost`; URL-encode special characters in the password.
- **AI request returns `503`:** The selected provider key is missing or was not loaded. Check the variable name and that the file is `backend/.env`, then restart the backend.
- **AI request returns `502`:** The provider rejected the request or returned an error. Check the response in the browser's Network tools and verify the provider, key, and model configuration.
- **Python cannot find a dependency:** From `backend`, run `.\.venv\Scripts\python.exe -m pip install -r ..\requirements.txt`.
- **npm cannot find `package.json`:** Change to the `frontend` folder before running `npm.cmd` commands.

See [API documentation](docs/API_DOCUMENTATION.md) for implemented endpoints and fields.

## Build the frontend

```powershell
cd frontend
npm.cmd run build
```

## AI Progress Tracker

The **AI Progress Tracker** lets you select a task, describe your current progress, and get an AI-generated report with:
- Completed work
- Remaining work
- Estimated completion percentage
- Current task status
- Progress feedback
- Suggested next focus

You can choose **Gemini**, **Grok**, or **Both** (side-by-side comparison with real response times).

### Setup

Configure the Gemini or Grok (xAI) key in `backend/.env` as described in [Environment variables](#environment-variables). Either key is optional; the tracker works with either provider or both. Restart the backend after changing `.env`.

Start both servers using the [local setup instructions](#local-setup-on-windows).

### Testing the AI Progress Tracker

1. Log in → click **AI Progress Tracker** in the sidebar.
2. Select a task from the dropdown.
3. Type your progress update (e.g. "Login page done, backend integration pending").
4. Choose **Gemini**, **Grok**, or **Both (compare)**.
5. Click **Check Progress** and wait for the report.

### Comparing both APIs

- Select **Both (compare)** to send the exact same input to both APIs simultaneously.
- Each report card shows the actual response time measured on the server.
- Evaluate **accuracy** (does the report match what you wrote?) and **clarity** (is it well organised?) yourself — the app does not auto-score.

## Focus Timer Time Reports API

Backend endpoints integrated with the `time_sessions` MySQL table:

- `GET /api/tasks/time-summary` — Total focus/break time and session counts across all tasks for the authenticated user.
- `GET /api/tasks/{task_id}/time-summary` — Total focus/break time and session count for a specific owned task.
- `GET /api/reports/time?range=daily` or `weekly` *(optional `target_date=YYYY-MM-DD`)* — Grouped daily or 7-day weekly time reports per task.
