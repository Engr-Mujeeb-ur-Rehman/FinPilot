# Running FinPilot

From the repository root, install the required dependencies in a fresh Python 3.11 environment and install the locked mobile dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
npm --prefix mobile ci
```

Run the backend and mobile/web frontend in **two separate terminals** from the repository root (`FinPilot/`).

## P3 model operations

From the repository root, supply completed adjusted daily OHLCV CSVs named by ticker. Each file needs `Date,Open,High,Low,Close,Volume`. Include warm-up history and an untouched holdout after the active model's published test period and every prior candidate evaluation. Each training and holdout split needs at least 100 labeled rows across 30 sessions with both outcome classes.

```powershell
python ml/training/evaluate_candidate.py --prices-dir ml/datasets/ohlcv --holdout-start YYYY-MM-DD
python ml/training/evaluate_candidate.py --promote CANDIDATE_ID --reason "Reviewed the dated holdout and candidate metrics"
python ml/training/evaluate_candidate.py --rollback --reason "Restored the previous model after review"
```

The training run prints the candidate ID and writes a report and model artifact under `ml/artifacts/releases/`. Both models use the same holdout. To qualify, a candidate must exceed 0.50 ROC-AUC, improve ROC-AUC by at least 0.01, and maintain balanced accuracy and average net return. The return comparison charges a 0.20% round-trip cost for each hypothetical long signal. It averages per-observation returns and represents an educational comparison. Promotion is a separate local maintainer action. Back up the release directory to retain the artifact history and rollback records.

### Demo and viva

1. Sign in on Expo Web, enter a ticker under **Overview → Investment risk**, and select **Assess investment risk**. Enter a proposed buy and a loss budget, then reduce the budget and observe the effect on the historical scenario percentage.
2. Save a stock prediction. In **Insights → Prediction history**, explain why the snapshot stays pending until its exact target session has a completed close.
3. Open **Insights → Model evaluation** for active-model accuracy, F1, and the correct/incorrect counts. Open **Model versions** for the active, previous, latest candidate, and release dates. Empty states are expected in a new account.
4. Explain the release workflow using the isolated integration test. It covers rejection, explicit promotion, and rollback without changing the workspace's serving model.

```powershell
python -m pytest backend/tests/test_candidate.py -q
```

For the viva, be ready to explain why a chronological holdout is essential, how outcomes that cross the split are excluded from training, how automatic Yahoo Finance headlines are filtered and when the app falls back to history alone, and how the loss budget changes the personal risk result. The current baseline's published test ends on December 3, 2026. As of December 11, the required 30 untouched trading sessions are not yet available.

## 1. Start the Backend (FastAPI)

```powershell
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- API base URL: `http://127.0.0.1:8000/api/v1`
- Health check: `http://127.0.0.1:8000/api/v1/health`
- Interactive API docs (Swagger): `http://127.0.0.1:8000/docs`

## 2. Start the Frontend (Expo Web & Physical Android Expo Go)

### Option A — Web Browser on This Laptop

In a second terminal:

```powershell
cd mobile
npm run web
```

- Web app URL: `http://localhost:8081`

### Option B — Android Studio wireless debugging and Expo Go

Use an Android 11+ phone and the computer on the same trusted Wi-Fi. Install Expo Go for SDK 58. In Android Studio, open **Pair Devices Using Wi-Fi**. On the phone, select **Developer options → Wireless debugging → Pair device with QR code** and scan Android Studio's QR code. [Android's wireless debugging guide](https://developer.android.com/tools/adb#wireless-android11-command-line) covers pairing and connection problems.

Start the API from `backend` with `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. ADB forwards both localhost ports over the paired connection. In another PowerShell terminal at the project root, run the following commands. Replace the device serial with the full first column from `adb devices -l` for the phone whose status is `device`. The same commands work with an Android Studio emulator serial.

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices -l
$serial = '<your device serial>'
& $adb -s $serial reverse --no-rebind tcp:8000 tcp:8000
& $adb -s $serial reverse --no-rebind tcp:8081 tcp:8081
cd mobile
$env:EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:8000/api/v1'
npx expo start --go --localhost --port 8081 --max-workers 1
```

Open `exp://127.0.0.1:8081` in Expo Go. If a saved backend override exists, check **Sign In → Server** and set it to `http://127.0.0.1:8000/api/v1`. A connection drop may require repeating the two reverse commands. After testing, stop Metro with Ctrl+C, remove the two mappings you created using `& $adb -s $serial reverse --remove tcp:8081` and `& $adb -s $serial reverse --remove tcp:8000`, then clear the temporary override with `Remove-Item Env:EXPO_PUBLIC_API_BASE_URL`.

For a fresh-account check, register a new user. **Overview → Investment risk** should appear above an empty portfolio. Open a ticker with completed price history, enter cash of 1,000, a proposed investment of 500 and a loss budget of 50. Leave the existing investment blank. The result should use zero existing investment. Lowering the budget to 5 cannot reduce the share of scenarios exceeding it. A proposed buy of 1,250 should show a 250 shortfall and hide the percentage. No holding is created. Results depend on completed prices and available headlines.

### Option C — Expo Go QR code over the local network

1. Use a trusted private network. Allow access to Metro and FastAPI on that network if Windows Firewall prompts you.
2. Start Metro with your Wi-Fi IP.

```powershell
cd mobile
$env:REACT_NATIVE_PACKAGER_HOSTNAME = "192.168.1.3"   # replace with your Wi-Fi IPv4 from `ipconfig` if it changes
npm run lan
```

3. Open **Expo Go** for SDK 58 on your Android phone and **scan the QR code** shown in the terminal (or tap **Enter URL manually** and enter `exp://192.168.1.3:8081`).
   - FinPilot automatically detects your laptop's LAN IP from Expo (`http://<laptop-ip>:8000/api/v1`). You can also inspect or override it on **Sign In → Server** or **Account → Backend Connection**.
   - Quick connectivity test from your phone's Chrome browser: open `http://192.168.1.3:8000/api/v1/health` — if you see `{"status":"ok",...}`, your phone and laptop can talk over Wi-Fi!
4. **Fallback if your Wi-Fi router blocks device-to-device LAN (`AP isolation`):**
   Expo SDK 58's built-in tunnel requires a free Expo account sign-in once (`--tunnel ngrok` is retired upstream):

```powershell
cd mobile
npx expo login        # one-time free Expo account login
npm run tunnel
```

### Verify the Expo build

Run these commands from `mobile` using Node 22.13 or newer. The scripts limit Metro to one worker and reuse its cache to reduce memory use. If Metro has stale files, run `npm run start -- --clear` once. For Android Studio devices connected via ADB, `npm run android` starts Metro and opens the app on an Android device.

```powershell
npm run typecheck
npm run test:risk
npm run build:android
npm run build:web
```

The Android export produces a Hermes bundle and assets under `mobile/dist/android`. It requires a compatible native runtime such as Expo Go. The web export goes to `mobile/web-build`. Neither command creates a standalone APK.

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
