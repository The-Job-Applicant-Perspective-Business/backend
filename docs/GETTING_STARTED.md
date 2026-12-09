# So You Just Cloned the Backend: What Now?

This runbook takes you from a fresh `git clone` of `The-Job-Applicant-Perspective-Business/backend` to a seeded local Express + MongoDB API server ready to pair with the `frontend` repository.

## 1. Prerequisites

- **Node.js:** v20.17+ (v24+ verified) and `npm`
- **Docker Desktop:** Used to run an isolated local MongoDB 7 instance (`tjap-mongo`) so local testing never touches production MongoDB Atlas
- **Git:** Feature branch workflow (`main` is protected for production releases; always branch off `main` using `git checkout -b <your-name>/<feature-slug>`)

## 2. Step-by-Step Local Sandbox Setup

### Step 1: Start Local MongoDB (`tjap-mongo`)

Create the local container once:

```bash
docker run -d --name tjap-mongo -p 127.0.0.1:27017:27017 mongo:7
```

On subsequent work sessions, wake the existing container with:

```bash
docker start tjap-mongo
```

### Step 2: Create `.env` (UTF-8 Without BOM)

Create `.env` from `.env.example`:

- **macOS / Linux / Git Bash:**
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell 5.1 (Mandatory BOM-Free Command):**
  ```powershell
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText("$PWD\.env", (Get-Content .env.example -Raw), $utf8NoBom)
  ```

Verify your `.env` keeps `MONGO_URI=mongodb://127.0.0.1:27017/tjap-local` and never points to a `mongodb.net` Atlas URI during local development.

### Step 3: Install Dependencies & Seed Local Accounts

```bash
npm install
npx tsx --env-file=.env src/scripts/seedDb.ts
```

`seedDb.ts` is idempotent (`$setOnInsert`) and provisions two local sandbox accounts:

- **Admin Account:** `admin-local@saiphhouse.com` / `LocalTest123!`
- **Employer (HR) Account:** `hr-local@saiphhouse.com` / `LocalTest123!`

### Step 4: Compile & Launch the API Server

- **Standard Compiled Run (matches production runtime):**
  ```bash
  npm run start:build
  ```
- **Hot-Reload Watch Mode (for active backend edits):**
  ```bash
  npm run dev
  ```

Confirm the server is listening at `http://127.0.0.1:5000` (`GET http://127.0.0.1:5000/` returns HTTP `200`).

## 3. Connecting the Frontend Repository

Once the backend is running on `http://127.0.0.1:5000`, switch to the companion `frontend` repository and follow **Path B** in `frontend/docs/GETTING_STARTED.md`:

1. Set `TJAP_UPSTREAM_API_ORIGIN=http://127.0.0.1:5000` and leave `NEXT_PUBLIC_TJAP_API_URL=` empty in `frontend/.env.local`.
2. Start the frontend (`npm run dev`).
3. Next.js proxies all `/api/v1/*` browser requests from `localhost:3000`, `hr.localhost:3000`, and `admin.localhost:3000` directly to `http://127.0.0.1:5000` with zero CORS preflight failures.

## 4. Running Verification Gates Before Opening a PR

```bash
npm run verify
```

*(Note: `npm test` runs `vitest run`, which currently exits with `No test files found` until unit or integration spec files are added under `src/`.)*

## 5. Common Traps & Troubleshooting

- **Windows UTF-8 BOM Corrupts `NODE_ENV`:** PowerShell's `Set-Content -Encoding UTF8` prepends a 3-byte BOM (`EF BB BF`) that causes Node's `--env-file=.env` loader to read the first key as `\uFEFFNODE_ENV`, leaving `process.env.NODE_ENV` undefined. Always write `.env` with `New-Object System.Text.UTF8Encoding($false)`.
- **Joi Rejects `.local` Email Addresses:** `Joi.string().email()` enforces standard IANA top-level domains and rejects pseudo-domains like `admin@tjap.local`. Always use standard `.com` addresses for test accounts.
- **Startup Crash (`JWT_SECRET environment variable is required`):** Legacy fallback secrets were removed during security hardening (`BE-SEC-01`). Ensure `JWT_SECRET` is populated in `.env`.
- **Forgot-Password Emails in Local Mode:** When `SIB_KEY` is blank in `.env`, `src/utils/email.ts` skips outbound Brevo API calls safely without throwing unhandled promise rejections.