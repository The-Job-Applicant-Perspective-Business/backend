# TJAP Backend Operations, RBAC & Production Architecture

This reference documents role enforcement, job lifecycle rules, scheduled background timers, and AWS production deployment boundaries for `The-Job-Applicant-Perspective-Business/backend`.

## 1. Role-Based Access Control (RBAC) & Account Sovereignty

- **Supported Roles (`src/utils/enums.utils.ts`):** `USER_ROLE_ENUM` defines exactly two roles: `hr` and `admin`.
- **Self-Registration Guard:** Public `POST /api/v1/auth/signup` and `POST /api/v1/users` reject `role="admin"` with HTTP `400`. Self-service registration creates `hr` accounts only.
- **Provisioning New Admin Accounts:** Administrator accounts must be inserted directly into the MongoDB `users` collection with a `bcrypt`-hashed password (`src/utils/bcrypt.ts`) and `role: "admin"`, or via `src/scripts/seedDb.ts` in local environments.
- **Session Lifecycle (`src/lib/middleware/auth.ts`):** Tokens are signed with `HS256` (`10d` expiry) and tracked in a sliding 10-session `user.tokenIds` array in MongoDB so logout and cascade deletion immediately invalidate active sessions.

## 2. Job Listing Lifecycle & Product Invariants

- **Job States:** `pending`, `active`, `inactive`, and `rejected` (managed via `PATCH /api/v1/jobs/:jobId` actions `approve`, `reject`, `set-active`, `set-inactive`, `re-apply`).
- **30-Day Automatic Inactivation:** Active job listings older than 30 days (`lastActiveDate`) are automatically transitioned to `status: "inactive"` by the scheduled background worker. Reactivating listings is a business-scope decision governed by the founder.
- **No Candidate Resume Collection (`NO_RESUME_COLLECTION`):** TJAP does not collect or store candidate resumes. Legacy S3 upload helpers (`src/utils/aws.utils.ts`), `POST /api/v1/jobs/:jobId/send-resumes`, and S3 environment keys (`AWS_ACCESS_KEY`, `AWS_SECRET_KEY`, `S3_Bucket_NAME`, `S3_URL`) are deprecated and remain inactive.
- **Location Search Minimum Limit:** `GET /api/v1/location/search` enforces `limit >= 200` in Joi query validation.

## 3. Scheduled Background Worker (`src/entrypoints/cron.ts`)

In production, PM2 runs two processes (`tjapServer` and `tjapCron`) defined in `productionPm2.config.cjs`. `tjapCron` executes four scheduled tasks on the `America/New_York` timezone:

- **`0 2 * * *` (Daily 02:00 AM ET):** `inactiveJobsCronJobService(30)` transitions `active` jobs with `lastActiveDate` older than 30 days to `inactive`.
- **`0 0 * * *` (Daily 12:00 AM ET):** `ResetTrackingData()` clears daily analytics tracking records.
- **`0 17 * * *` (Daily 05:00 PM ET):** `createDailyAdminNotification()` generates the daily administrative summary notification.
- **`0 17 * * 6` (Saturdays 05:00 PM ET):** `createWeeklyAdminNotification()` generates the weekly administrative summary notification.

## 4. Production AWS Infrastructure (Account `339712895738`)

- **Public API Endpoint:** `https://api.thejobapplicantperspective.com/api/v1`
- **CDN & TLS Edge:** AWS CloudFront distribution `E2UHGLH5EAXCI5` (`d1965qpcdgzicm.cloudfront.net`) with ACM certificate for `api.thejobapplicantperspective.com`.
- **Origin Compute Host:** AWS EC2 instance `i-0463540c51a529c86` (`tjap-backend-production`, `us-east-2`, Ubuntu 24.04 LTS, Node.js v20.17.0) running `tjapServer` and `tjapCron` under PM2.
- **Production Database:** MongoDB Atlas cluster `cluster0.a3quc.mongodb.net/tjap-production`.
- **Safe Deployment Hygiene:** Always deploy from clean `main` commits, keep production `.env` out of Git, and never overwrite PM2 process state with `pm2 save` unless both `tjapServer` and `tjapCron` are verified online.

## 5. Admin Dashboard Traffic Reporting (Google Analytics 4 Data API)

- **Endpoint:** `GET /api/v1/analytics/views` (`src/apps/analytics/analytics.controller.ts`).
- **GA4 Integration:** When `GA4_PROPERTY_ID` (numeric GA4 property ID for measurement stream `G-NVSJZNN10E`), `GA4_CLIENT_EMAIL`, and `GA4_PRIVATE_KEY` are set in `.env`, the backend queries the Google Analytics Data API (`@google-analytics/data`) for daily `screenPageViews` and maps them into the Admin Dashboard chart.
- **Local Fallback:** When GA4 credentials are omitted in local sandboxes, `GetViewsCount` falls back cleanly to MongoDB `AnalyticsModel` records without failing.
