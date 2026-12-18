# FinTwinAI

Run the local expo with `npm run competition` and open http://127.0.0.1:4350/decision. The [competition walkthrough](docs/competition-demo.md) includes a synthetic statement, independent arithmetic and rehearsal instructions.

**Your AI-powered financial twin.** Upload your monthly finances, ask questions about expenses, savings, loans, and life decisions — FinTwinAI builds a personalized digital twin and forecasts your financial trajectory with explainable AI.

---

## Import Excel statements

In **Records**, drop an `.xlsx` or `.xls` file onto the upload area. FinTwin combines transactions from all visible sheets with matching headers. Hide duplicate sheets before uploading. Review the transactions and monthly totals before saving.

For protected statements, enter the file password once. While Records stays open, FinTwin sends the last successful password with subsequent uploads of the same file type. Choose **Forget password** or leave Records to clear it. A different password prompts you again.

| Date | Description | Type | Amount |
| --- | --- | --- | ---: |
| 2025-05-01 | Salary | Credit | 50000 |
| 2025-05-02 | Groceries | Debit | 1250.50 |

You can also use separate **Debit** and **Credit** columns in place of **Type** and **Amount**. Use Excel date cells or dates like `2025-05-02` or `02/05/2025`. Rows without a recognized date or a nonzero amount are skipped. Formulas use values last saved by Excel. The default limit is 5,000 rows across visible sheets, including headers and blank rows.

## What it does

FinTwinAI is a **multi-agent financial coaching platform**. Instead of generic budgeting apps, it simulates *your* financial future by combining four layers:

| Layer | Engine | What it does |
|-------|--------|--------------|
| 🧬 **Digital Twin** | `FinancialDigitalTwinEngine` | Builds your financial profile from monthly data |
| 🤖 **Agent Intelligence** | 4 specialized AI agents | Spending, Investment, Risk & Goal agents each analyze your twin |
| 📊 **Forecasting** | `ForecastingScenarioEngine` | Runs scenario simulations (inflation, home, MBA, job loss, etc.) |
| 💡 **Explainable AI** | `ExplainabilityEngine` | Translates model outputs into human-readable insights |

---

## Features

- **Scenario simulation** — "What if inflation jumps 8%?" "Can I afford a house in 24 months?"
- **Multi-agent analysis** — 4 AI agents give specialized takes on your finances
- **Interactive forecasts** — Live charts with 6M / 12M / 24M / 36M projections
- **Explainable insights** — Every prediction comes with a plain-English rationale
- **AI fine-tuning pipeline** — Train a personalized model on your own data + FinGPT datasets
- **Local-first** — The competition launcher runs on loopback without hosted AI. Optional Groq narration requires FINTWIN_HOSTED_AI_OPT_IN=1 and a configured key; financial context may then be sent to Groq.
- **Dark + light mode** — Built-in theme toggle

---

## Quick start

```bash
# Backend (Windows PowerShell)
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app:app --reload --port 8000

# Backend (macOS / Linux / Bash)
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --reload --port 8000

# Frontend
cd ../frontend
npm install
npm run dev    # opens http://localhost:5173
```

Copy the `.env.example` files to `.env` for each package and fill in your values.

---

## API endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/datasets/summary` | Dataset overview |
| `POST` | `/twin/profile` | Build a financial twin profile |
| `POST` | `/forecast/scenario` | Run a scenario forecast |
| `POST` | `/chat` | Ask the twin a question (uses AI agents + optional personalized model) |
| `POST` | `/training/personalization-export` | Export personalization samples |

See the [backend README](./backend/README.md) for training details.

---

## Architecture

```
User →  React Frontend (Vite + Recharts)
        │  local forecast + chat UI
        │
        ▼
  FastAPI Backend (Python)
  ├── Auth (JWT)
  ├── API  (/twin, /forecast, /chat, /training)
  ├── Agents  (Spending • Investment • Risk • Goal)
  ├── Core   (Twin Engine • Forecasting • Explainability)
  ├── Services  (Personalized model inference)
  └── Training  (FinGPT + personalization fine-tuning)
```

---

## Tech stack

![Python](https://img.shields.io/badge/Python-3.10+-4B7896?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white)
![Recharts](https://img.shields.io/badge/Recharts-2.12-63B388?logo=github&logoColor=white)

AI models: [FinGPT](https://github.com/Fireshine2019/FinGPT) datasets · Qwen2.5 · Optional scikit-learn specialists. Legacy forecast presets are deterministic drift assumptions.

---

## License

[MIT](./LICENSE)
