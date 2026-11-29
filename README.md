# ⚙️ The Job Applicant Perspective (TJAP) — Backend REST API

The reconstructed, TypeScript-hardened **Node.js**, **Express**, and **MongoDB** REST API powering **The Job Applicant Perspective (TJAP)**. Rebuilt from the ground up with strict static typing, fail-fast secret validation, and role-based access control to serve the candidate, employer (`hr`), and administrative (`admin`) frontends.

---

## 🎯 Core Architecture & Security Guarantees

* **🛡️ Full TypeScript Source Custody:** Reconstructed into 87 clean ES module TypeScript files (`NodeNext`) compiling with zero `tsc` errors.
* **🔑 Fail-Fast Authentication & RBAC:** Enforces `HS256` JSON Web Tokens backed by a sliding 10-session token registry in MongoDB, fail-fast `JWT_SECRET` startup verification (eliminating legacy fallback secrets), and strict role separation between `hr` and `admin` accounts.
* **🗑️ Candidate Privacy by Design (`NO_RESUME_COLLECTION`):** Candidate resume storage and S3 file ingestion endpoints are permanently deprecated to eliminate unnecessary personal data liability.
* **📧 Resilient Transactional Email:** Case-normalized password recovery flows (`trim().toLowerCase()`) paired with awaited Brevo (Sendinblue) API delivery and defensive error handling.
* **♿ Accessible Error & Validation Contracts:** Structured JSON error envelopes with clear, deterministic Joi request validation messages designed to support WCAG 2.2 AA accessible form feedback on the frontend.

---

## 🛠️ Technology Stack

* **Runtime & Language:** Node.js 20.17+ (ES Modules), TypeScript 5.4+, `tsx`
* **Web Framework & Security:** Express 4.19, `helmet`, `cors`, `express-xss-sanitizer`, `express-mongo-sanitize`, `morgan`
* **Database & Validation:** MongoDB (via Mongoose 8.4) and Joi 17 request/query validators
* **Auth, Mail & Scheduling:** `jsonwebtoken`, `bcrypt`, Brevo REST API (`axios`), and `node-cron` background worker entrypoint
* **Testing:** Vitest, Supertest, and `mongodb-memory-server`

---

## 🚀 Local Development Setup

### 1. Prerequisites

* **Node.js:** v20.17+
* **MongoDB:** Local MongoDB instance (e.g., Docker `mongo:7` container bound to `127.0.0.1:27017`)

### 2. Environment Configuration

Copy `.env.example` to `.env` using **UTF-8 without BOM** (Windows PowerShell `Set-Content -Encoding UTF8` adds a 3-byte BOM that corrupts the first environment key read by `node --env-file=.env`):

```env
NODE_ENV=development
PORT=5000
SERVER_PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/tjap-local
JWT_SECRET=replace_with_a_strong_random_secret
CORS=[http://hr.localhost:3000](http://hr.localhost:3000),[http://admin.localhost:3000](http://admin.localhost:3000)
SIB_KEY=your_brevo_api_key
SIB_NAME=The Job Applicant Perspective
SIB_SOURCE=noreply@thejobapplicantperspective.com
```

### 3. Install, Seed & Run

```bash
npm install
npx tsx --env-file=.env src/scripts/seedDb.ts
npm run start:build
```

* **API Base URL:** `http://127.0.0.1:5000/api/v1`
* **Local Sandbox Accounts (via `seedDb.ts`):**
  * **Admin:** `admin-local@saiphhouse.com` / `LocalTest123!`
  * **Employer (HR):** `hr-local@saiphhouse.com` / `LocalTest123!`

*(Note: Joi email validation enforces standard IANA top-level domains; always use valid `.com` or standard domain addresses when seeding local test users.)*

---

## 📜 Available Scripts

* `npm run typecheck` — Runs `tsc --noEmit` static type verification.
* `npm run build` — Compiles `src/` TypeScript modules into `dist/`.
* `npm run verify` — Runs `typecheck` and `build` sequentially.
* `npm run start:build` — Compiles TypeScript and starts the production server (`node --env-file=.env dist/entrypoints/server.js`).
* `npm run dev` — Starts the HTTP API server in hot-reload watch mode (`tsx watch`).
* `npm run dev-cron` — Starts the scheduled background worker in watch mode.
* `npm test` — Executes the Vitest test suite (`vitest run`).

---

## 🔌 Core REST API Surface (`/api/v1`)

* **Authentication (`/api/v1/auth`):** `POST /login`, `GET /me`, `POST /check-exist`, `POST /signup` (HR self-registration), `POST /forgot-password`, `POST /forgot-password-complete`, `DELETE /logout`
* **Users & Employers (`/api/v1/users`):** `GET /` (Admin directory), `PUT /:userId` (profile updates), `DELETE /:userId` (Admin cascade delete)
* **Job Postings (`/api/v1/jobs`):** `GET /`, `POST /`, `PUT /:jobId`, `PATCH /:jobId` (`approve`, `reject`, `set-active`, `set-inactive`, `re-apply`), `DELETE /:jobId`
* **Applications (`/api/v1/job-applications`):** `GET /`, `PATCH /:id` (`approve`, `reject`)
* **Company Reviews (`/api/v1/reviews` & `/api/v1/companies`):** Review submission, Admin moderation (`status[]` filtering), company metadata updates, and bulk review transfers
* **Analytics & Utilities (`/api/v1/analytics`, `/api/v1/notifications`, `/api/v1/location`):** Date-range traffic metrics, post/review counters, role-scoped notifications, and US city search (`limit >= 200`)

---

## 📂 Repository Architecture

* `src/entrypoints/` — `server.ts` (Express HTTP server) and `cron.ts` (scheduled maintenance jobs).
* `src/apps/` — Domain modules (`analytics`, `auth`, `common`, `company`, `job`, `jobApplication`, `location`, `notification`, `review`, `user`), each containing `router`, `controller`, `service`, and `validation` layers.
* `src/models/` — Mongoose schemas (`user`, `job`, `jobApplication`, `review`, `reviewCompany`, `analytics`, `adminNotification`, `hrNotification`, `city`, `state`, `country`, `userTracking`).
* `src/lib/` — Auth middleware, centralized API error handlers, Joi query/body validators, and Express async wrappers.
* `src/utils/` — Database connection (`connectDB.ts`), password hashing, JWT helpers, email templates, and role enums.
* `src/scripts/` — Idempotent local database seeding (`seedDb.ts`).
