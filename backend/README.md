# CreditGuard B2B Credit-Risk API (`backend/`)

FastAPI (Python 3.12) backend for **CreditGuard**, an explainable B2B SaaS credit-risk API built for Indian NBFCs, MFIs, and co-operative banks.

---

## 1. Setup

From the repository root:

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Generate the model artifact (if missing)

The API loads `ml/model_artifacts/creditguard.joblib` once during FastAPI `lifespan` startup and fails fast if it does not exist. If the artifact is missing, run the training script from the `ml/` directory:

```bash
cd ../ml
python generate_data.py   # if msme_synthetic.csv is not yet present
python train_model.py
cd ../backend
```

Optional environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CREDITGUARD_MODEL_PATH` | `../ml/model_artifacts/creditguard.joblib` | Override path to `creditguard.joblib` |
| `CREDITGUARD_DATA_PATH` | `../ml/data/msme_synthetic.csv` | Override path to synthetic MSME CSV used by `GET /fairness` |
| `CREDITGUARD_DB_PATH` | `./creditguard_saas.db` | Override path to SQLite database file |
| `CREDITGUARD_PII_SALT` | Random per-process salt | Server-side salt for DPDP borrower identifier hashing in `audit_log` |

### Seeding the 3 Demo Tenants

On first startup (when `tenants` is empty), `init_db()` automatically creates the SQLite schema in WAL mode and seeds the three default lender tenants. You can also seed explicitly before starting `uvicorn`:

```bash
python -c "from db import init_db; init_db(seed=True, print_seed_keys=True)"
```

---

## 2. Run the Server

```bash
uvicorn main:app --reload --port 8000
```

CORS is configured exclusively for `http://localhost:5173`.

---

## 3. Demo Tenants, Plans & API Keys

Three lender tenants are seeded once on first boot. Raw API keys (`cg_live_...`) are **generated randomly and printed once to stdout at seed time**; only their **SHA-256 hashes** are stored in SQLite (`tenants.api_key_hash`), and authentication uses constant-time `hmac.compare_digest`.

| Tenant | Plan | Monthly Quota (`/predict` + `/simulate`) | Key Format |
| --- | --- | --- | --- |
| **Ballari Co-op Bank** | `starter` | 1,000 requests/month | `cg_live_<printed_once_at_seed>` |
| **Pragati NBFC** | `growth` | 10,000 requests/month | `cg_live_<printed_once_at_seed>` |
| **Kaveri Microfinance** | `enterprise` | 50,000 requests/month | `cg_live_<printed_once_at_seed>` |

> **DPDP Privacy Note**: `audit_log` never stores `borrower_name` or other direct identifiers in plain text. Borrower names are masked (`"Rajesh Kumar"` → `"R*** K***"`) in `borrower_masked` and hashed with a server-side salt in `borrower_ref_hash`. Raw API keys and borrower names are also scrubbed from structured JSON logs.

Export one of the printed seed keys in your shell for the `curl` examples below:

```bash
export CG_API_KEY="cg_live_<paste_key_from_seed_output>"
```

---

## 4. `curl` Examples for Every Route

### `GET /health` (open — no API key required)

```bash
curl -s http://localhost:8000/health
```

### `POST /predict` (metered, writes DPDP-safe row to `audit_log`)

```bash
curl -s -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CG_API_KEY" \
  -d '{
    "weekly_upi_income": 6500,
    "income_volatility": 0.32,
    "bill_streak": 8,
    "emi_to_income": 0.22,
    "positive_cashflow_days_pct": 74.5,
    "bureau_score": 685,
    "loan_amount": 75000,
    "tenure": 12,
    "borrower_name": "Rajesh Kumar"
  }'
```

### `POST /simulate` (metered including LRU cache hits, model-driven What-If grid search)

```bash
curl -s -X POST http://localhost:8000/simulate \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CG_API_KEY" \
  -d '{
    "weekly_upi_income": 4500,
    "income_volatility": 0.55,
    "bill_streak": 2,
    "emi_to_income": 0.45,
    "positive_cashflow_days_pct": 50.0,
    "bureau_score": 540,
    "loan_amount": 120000,
    "tenure": 18
  }'
```

### `POST /early-warning` (12-week cashflow drop monitor with `en` / `kn` / `hi` templates)

```bash
curl -s -X POST http://localhost:8000/early-warning \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CG_API_KEY" \
  -d '{
    "weekly_series": [5000, 5200, 4800, 5100, 4900, 5300, 5000, 4950, 5050, 2600, 2400, 2500],
    "lang": "kn",
    "borrower_name": "Manjunath Gowda"
  }'
```

### `GET /fairness` (cached held-out test-set fairness & 200-borrower counterfactual audit)

```bash
curl -s http://localhost:8000/fairness \
  -H "X-API-Key: $CG_API_KEY"
```

### `POST /kfs` (RBI Key Fact Statement — reducing-balance EMI & schedule)

```bash
curl -s -X POST http://localhost:8000/kfs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CG_API_KEY" \
  -d '{
    "amount": 100000,
    "apr": 24,
    "tenure_months": 12
  }'
```

### `GET /saas-usage` (current tenant billing usage & remaining monthly quota)

```bash
curl -s http://localhost:8000/saas-usage \
  -H "X-API-Key: $CG_API_KEY"
```

### `GET /audit-log?limit=50` (recent decisions strictly scoped to the authenticated tenant; max 200)

```bash
curl -s "http://localhost:8000/audit-log?limit=50" \
  -H "X-API-Key: $CG_API_KEY"
```

---

## 5. Route Mapping to `frontend/src/api.js`

| Backend Route | Method | Auth | Replaces `frontend/src/api.js` (and workspace `src/services/api.ts`) |
| --- | --- | --- | --- |
| `/health` | `GET` | Open | `checkHealth()` / health probe |
| `/predict` | `POST` | `X-API-Key` | `predictRisk(payload)` (`underwritingApi.evaluate`) |
| `/simulate` | `POST` | `X-API-Key` | `simulateWhatIf(payload)` (`underwritingApi.simulate`) |
| `/early-warning` | `POST` | `X-API-Key` | `checkEarlyWarning(payload)` (`alertsApi.getAlerts` / scan) |
| `/fairness` | `GET` | `X-API-Key` | `getFairnessAudit()` (`fairnessApi.getAudit`) |
| `/kfs` | `POST` | `X-API-Key` | `generateKfs(payload)` (`finteachApi.computeEmiPlan`) |
| `/saas-usage` | `GET` | `X-API-Key` | `getSaasUsage()` (tenant plan & quota meter) |
| `/audit-log` | `GET` | `X-API-Key` | `getAuditLog(limit)` (`underwritingApi.getAssessments`) |

---

## 6. Known Limits

- **Single-worker rate limiter**: `SlidingWindowRateLimiter` (60 requests/minute per API key, returning `429` with `Retry-After`) stores timestamps in process memory. It is **single-worker only**—when scaling to multiple `uvicorn` / `gunicorn` workers, replace the backing store with Redis (e.g., sorted-set or Lua sliding window).
- **SQLite persistence**: Uses `sqlite3` in WAL mode with `BEGIN IMMEDIATE` atomic transactions for metering and audit writes. Suitable for single-node deployments and moderate concurrency; migrate to PostgreSQL for multi-node high-throughput SaaS workloads.
- **Synthetic training data**: The bundled XGBoost model and held-out fairness audit rely on `msme_synthetic.csv` (20,000 synthetic Indian MSME rows), not live bureau or bank feeds. Retrain and recalibrate on audited historical loan performance before production credit underwriting.
- **Fairness proxy caveat**: `gender` and `pincode_cluster` are excluded from the model's feature list (so flipping them directly changes 0 decisions in counterfactual tests), **but indirect proxy effects through correlated financial or cashflow features remain possible** and require ongoing disparate-impact monitoring.

---

## 7. Run Tests

```bash
pytest -q
```

All tests run against isolated temporary SQLite databases (`tmp_path`) without mutating your development database.

---

## Frontend Switchover (`frontend/src/api.js`)

1. Toggle off mock mode with the one-line change:
   ```js
   const USE_MOCK = false;
   ```
2. Point the API base URL to the FastAPI server:
   ```js
   const API_BASE_URL = "http://localhost:8000";
   ```
3. Send the tenant key in the `X-API-Key` request header on every non-`/health` call (and read `{ error, detail }` on non-2xx responses):
   ```js
   headers: {
     "Content-Type": "application/json",
     "X-API-Key": apiKey,
   }
   ```
