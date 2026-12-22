# Android standalone build

The personal Android release uses the free Cloudflare Worker and D1 database in [wrangler.toml](../cloudflare/wrangler.toml). Check [API health](https://finpilot-p4.finpilot-mujeeb.workers.dev/api/v1/health) without a token. D1 starts empty and each new account receives one empty portfolio. The local FastAPI database, demo credentials and administrator role are never imported. A development account will need a separate registration.

## Data and limits

- Android stores the bearer token in Expo SecureStore. The Worker stores its digest and expires sessions after 12 hours. Account registration always creates a regular user. Use a unique password. Email verification and password recovery are unavailable.
- The phone asks Yahoo Finance directly for US dollar equity prices and news. This reveals the requested symbols to the data provider. Cloudflare handles sign-in, portfolios, preferences and saved predictions. The app needs internet access. Rate limits and missing market data can interrupt a check.
- Price history uses completed US sessions. The packaged calendar covers 2020 through 2036. A percentage reports how often the combined position exceeded the user's loss limit in past 20-session windows, after the news adjustment. Negative scores increase historical losses by up to 50%, capped at the position value. Missing news is disclosed. Predictions and outcomes come from the device and are personal records. They must never be treated as independently verified performance.
- Android runs the exported XGBoost trees and FinBERT locally. A new install needs space for the APK and a second copy of roughly 438 MB of weights after first use. The Android engine omits SHAP explanations and uses the mobile portfolio optimizer. History refresh checks up to five pending symbols at a time within the one-year data window.
- The FinBERT snapshot comes from [ProsusAI/finbert](https://huggingface.co/ProsusAI/finbert) at revision `0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031`. The original weights and vocabulary are paired with an ONNX graph for Android. Respect [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) and the market provider's terms. This build is for personal academic use.

## Build on Windows with PowerShell 7

Use the project virtual environment with the existing ML dependencies plus ONNX, ONNX Runtime and tokenizers. Use only trusted local training artifacts. Install Node 22.17 or later, Android Studio, the Android SDK, Java 17 and the SDK tools requested by Gradle. The build targets ARM64.

```powershell
.\.venv\Scripts\python.exe ml\export_android.py
.\.venv\Scripts\python.exe ml\check_android_finbert.py
Set-Location mobile
npm ci
Set-Location ..
.\.venv\Scripts\python.exe ml\check_android_direction.py
Set-Location mobile
npm run typecheck
npm run test:risk
node --experimental-strip-types tests/androidLive.mjs
.\release.ps1
```

The live smoke test uses desktop ONNX Runtime with the Android JavaScript code. It requires live prices and recent headlines. The APK requires the native Android module. Expo Go cannot load it.

The release script builds unsigned, signs with a private key outside the repository under `%USERPROFILE%\.finpilot-signing`, then checks the signature of `mobile/FinPilot-arm64.apk`. Keep the original key and a secure backup of its password for updates. The password file is protected by Windows DPAPI and is tied to the Windows user profile. Do not upload those files.

## Local Worker tests

From `cloudflare`, run `npx wrangler d1 migrations apply finpilot-p4 --local` and `npx wrangler dev --local --ip 127.0.0.1 --port 8774`. From the repository root in a second terminal run `.\.venv\Scripts\python.exe cloudflare\test_local.py`. The tests create disposable accounts in the emulator only.

## Acceptance checks

Install the verified APK on the paired Pixel. Start with a new account and confirm there are no holdings. Check a US stock, vary the investment and affordable loss, inspect the headline source and count, save a prediction, restart and confirm persistence. Repeat over cellular with Wi-Fi off and the laptop shut down. Wireless ADB disconnects during the final check.

## Android 0.1.1 crash regression

Keep the ONNX Runtime consumer rules in the native model module. Release optimization previously removed or renamed Java bindings that JNI uses when converting a model result. Check the R8 mapping before signing. Test the signed release with an empty account, search for a stock, refresh news, retry an unavailable symbol and open another valid ticker. The Pixel test used 231 AAPL windows with a $1,000 purchase. In that snapshot 144 losses exceeded $20 and 11 exceeded $100. Counts change with market data and news.
