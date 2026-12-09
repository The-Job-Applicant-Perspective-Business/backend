# The Job Applicant Perspective (TJAP) - Backend REST API

TypeScript-hardened **Node.js**, **Express**, and **MongoDB** REST API powering **The Job Applicant Perspective (TJAP)**. Serves the public candidate job/company feeds, employer (`hr`) portal, and administrative (`admin`) moderation workspace, pairing with the [TJAP Frontend Repository](https://github.com/The-Job-Applicant-Perspective-Business/frontend).

## So You Just Cloned This Repo: What Now?

Start with the operational runbooks in `docs/`:

- **[docs/GETTING_STARTED.md](docs/GETTING_STARTED.md):** Step-by-step Day-One setup ("So You Just Cloned the Backend: What Now?"), Docker MongoDB container startup, local test account seeding, API launch commands, pairing with the `frontend` repo, and Windows BOM/Joi troubleshooting.
- **[docs/OPERATIONS_AND_RBAC.md](docs/OPERATIONS_AND_RBAC.md):** Role-based access control (`hr` vs. `admin`), direct MongoDB admin provisioning, job status lifecycle, scheduled background timers (`src/entrypoints/cron.ts`), and AWS EC2/CloudFront production topology.

## 60-Second Quick Start (Local Sandbox)

1. Start a local MongoDB 7 container bound to `127.0.0.1:27017`:
   ```bash
   docker run -d --name tjap-mongo -p 127.0.0.1:27017:27017 mongo:7
   ```
2. Copy `.env.example` to `.env` in **UTF-8 without BOM**, install packages, seed local accounts, and start the server:
   ```bash
   npm install
   npx tsx --env-file=.env src/scripts/seedDb.ts
   npm run start:build
   ```
3. Verify the API responds at `http://127.0.0.1:5000` and connect the companion `frontend` repository (`localhost:3000`, `hr.localhost:3000`, `admin.localhost:3000`) via [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md).

## Core REST API Surface (`/api/v1`)

- **Authentication (`/api/v1/auth`):** `POST /login`, `GET /me`, `POST /check-exist`, `POST /signup` (HR self-registration only), `POST /forgot-password`, `POST /forgot-password-complete`, `DELETE /logout`
- **Users & Employers (`/api/v1/users`):** `GET /` (Admin directory), `PUT /:userId` (profile updates), `DELETE /:userId` (Admin cascade delete)
- **Job Postings (`/api/v1/jobs`):** `GET /`, `POST /`, `PUT /:jobId`, `PATCH /:jobId` (`approve`, `reject`, `set-active`, `set-inactive`, `re-apply`), `DELETE /:jobId`
- **Applications (`/api/v1/job-applications`):** `GET /`, `PATCH /:id` (`approve`, `reject`)
- **Company Reviews (`/api/v1/reviews` & `/api/v1/companies`):** Public review submission, Admin moderation (`status[]` query filter), company metadata updates, and bulk review transfers
- **Analytics & Utilities (`/api/v1/analytics`, `/api/v1/notifications`, `/api/v1/location`):** Date-range traffic metrics, post/review counters, role-scoped notifications, and US city search (`limit >= 200`)

## Verification & Build Scripts

- `npm run typecheck` : Runs `tsc --noEmit` across all TypeScript source modules.
- `npm run build` : Compiles `src/` ES modules into `dist/`.
- `npm run verify` : Executes `typecheck` and `build` sequentially.
- `npm run start:build` : Compiles TypeScript and starts `dist/entrypoints/server.js` with `--env-file=.env`.
- `npm run dev` : Runs `src/entrypoints/server.ts` in hot-reload watch mode (`tsx watch`).
- `npm test` : Executes the Vitest suite (`vitest run`).