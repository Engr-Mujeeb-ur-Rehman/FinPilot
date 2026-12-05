# Running FinPilot

Run the backend and mobile/web frontend in **two separate terminals** from the repository root (`FinPilot/`).

## 1. Start the Backend (FastAPI)

```powershell
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- API base URL: `http://127.0.0.1:8000/api/v1`
- Health check: `http://127.0.0.1:8000/api/v1/health`
- Interactive API docs (Swagger): `http://127.0.0.1:8000/docs`

## 2. Start the Frontend (Expo Web & Mobile)

In a second terminal:

```powershell
cd mobile
npx expo start --web
```

- Web app URL: `http://localhost:8081`
- For Expo Go / Android interactive mode instead of opening web directly:

```powershell
cd mobile
npm start
```

> **Note for physical Android device (Expo Go):**
> Web automatically uses `http://127.0.0.1:8000/api/v1`, while native mobile defaults to `DEFAULT_LAN_API_BASE_URL` in [mobile/src/services/api.ts](mobile/src/services/api.ts) and can be updated directly on the **Sign In → Server** panel or **Account → Backend Connection** card.

## 3. Seeded Local Accounts

On startup, the backend initializes SQLite (`data/finpilot.sqlite3`) and ensures two local evaluation accounts exist (override via `FINPILOT_*` environment variables in `.env.example`):

| Role | Email | Password | Access |
| --- | --- | --- | --- |
| **Standard User** | `demo@finpilot.local` | `Demo@12345` | Home, Markets, Portfolio, Insights, Account |
| **Administrator** | `admin@finpilot.local` | `Admin@12345` | All user tabs + **Admin Panel** (`/api/v1/admin/*`) |

You can also register new accounts directly from the **Create an account** screen (`/api/v1/auth/register`).

## 4. First-Time Dependency Install (if needed)

```powershell
# Backend
cd backend
python -m pip install -r requirements.txt

# Mobile
cd mobile
npm install
```

## 5. Checks, Tests & Model Training

```powershell
# Retrain & evaluate P1 baseline ML models (saves artifact + report + DB metrics)
python ml/training/train_baselines.py

# Backend tests (auth, RBAC, isolation, feature leakage, predictions, SciPy optimizer)
cd backend
python -m pytest -v

# Mobile TypeScript check
cd mobile
npm run typecheck
```
