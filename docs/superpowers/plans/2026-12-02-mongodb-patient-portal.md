# MongoDB Patient Portal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add real patient accounts and MongoDB-backed profiles, doctor availability, appointments, OP queues, medical records, prescriptions, and in-app notifications to PulsePoint.

**Architecture:** An Express server serves the existing frontend and a same-origin REST API. Mongoose stores patients, doctors, appointments, medical records, notifications, and sessions; the patient portal authenticates with an HTTP-only session cookie and refreshes live status/queue data every 10 seconds. Existing DSA and emergency dashboards remain, and their patient/doctor/appointment workflows use the shared API.

**Tech Stack:** Node.js, Express, MongoDB, Mongoose, express-session, connect-mongo, bcryptjs, dotenv, browser JavaScript, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-02-mongodb-patient-portal-design.md`

## Global Constraints

- Default `MONGODB_URI` to `mongodb://127.0.0.1:27017/pulsepoint`; allow Atlas through environment configuration.
- Hash passwords; never send password hashes, session secrets, or database URIs to the browser.
- Scope patient reads/writes to the authenticated patient ID; patient routes must not trust an ID supplied by the browser for ownership.
- Keep all sample names, appointments, and records fictional; show a persistent classroom-demo notice.
- Refresh doctor availability and queue state every 10 seconds while the Patient Portal is open.
- Cancellation/rescheduling is allowed only for future appointments in `Booked` status; check-in requires a doctor status of `In OP`.
- No external email/SMS, production clinical guidance, or regulatory claims.

## Review Focus

- Duplicate or malformed signup details must return clear validation errors and never create duplicate accounts. (Task 2: auth validation tests.)
- An unauthenticated user or a different patient must not read or change another patient's profile, appointments, records, or notifications. (Task 2: route ownership tests.)
- Appointment booking against a doctor who is not bookable, cancellation after check-in, or check-in while OP is closed must be rejected without changing the queue. (Task 3: appointment state tests.)
- Concurrent check-ins for one doctor must not allocate the same queue token. (Task 3: queue token test.)
- If MongoDB is unavailable, startup must show a clear connection error and must not silently save patient data to localStorage. (Task 1: startup failure test.)

---

### Task 1: Server setup and database connection

**Files:**
- Create: `package.json`, `.env.example`, `.gitignore`
- Create: `server.js`, `server/app.js`, `server/db.js`
- Create: `tests/server.test.cjs`
- Modify: `index.html` only if required for the server startup entry point

**Interfaces:**
- `server/db.js` exports `connectDatabase(uri)` and `disconnectDatabase()`.
- `server/app.js` exports `createApp()` for tests and startup.
- `server.js` loads environment, connects MongoDB, starts the HTTP server, and reports startup failures.
- API health contract: `GET /api/health` returns `{ status: "ok", database: "connected" }` only after the database is connected.

- [ ] **Step 1: Write failing server tests** for health response, static app delivery, and explicit database-unavailable startup failure.
- [ ] **Step 2: Run `node --test tests/server.test.cjs`** and confirm failures because the server modules/endpoints do not exist.
- [ ] **Step 3: Implement package scripts/dependencies and server/database modules.** Serve only the app's frontend files; do not expose `.env` or server implementation paths as static assets.
- [ ] **Step 4: Run the server tests** with a temporary local MongoDB instance and verify health reports connected only after connection.

### Task 2: Mongo models, session auth, and fictional seed data

**Files:**
- Create: `server/models/Patient.js`, `Doctor.js`, `Appointment.js`, `MedicalRecord.js`, `Notification.js`
- Create: `server/middleware/requirePatient.js`
- Create: `server/routes/auth.js`, `scripts/seed.js`
- Create: `tests/auth.test.cjs`, `tests/seed.test.cjs`
- Modify: `server/app.js`, `.env.example`, `package.json`

**Interfaces:**
- Patient model owns identity/contact, optional health profile, and `passwordHash`; no plaintext password field is persisted.
- Doctor model owns the approved doctor catalog and status fields (`Available`, `In OP`, `In Consultation`, `On Break`, `Unavailable`) plus `nextToken`.
- Doctor profile fields include avatar initials, qualifications, years of experience, department, specialization, consultation fee, schedule, and sample rating.
- Appointment references `patientId` and `doctorId` and stores date/time, status, token, and `checkedInAt`.
- `POST /api/auth/register`, `/login`, `/logout`; `GET /api/auth/session` returns the safe signed-in patient profile.
- `PATCH /api/profile` updates only the signed-in patient's name/contact/optional health fields after server-side validation.
- `requirePatient` supplies the authenticated patient document to downstream routes.

- [ ] **Step 1: Write failing auth and seed tests** for validation, duplicate email, password hash, login/logout, session access, patient-owned profile updates, 18 fictional doctors, at least 50 fictional patients, varied appointment statuses, and idempotent seed reruns.
- [ ] **Step 2: Run `node --test tests/auth.test.cjs tests/seed.test.cjs`** and confirm the expected missing-route/model failures.
- [ ] **Step 3: Implement Mongoose schemas, Mongo-backed sessions, bcrypt password hashing, auth routes, and idempotent fictional doctor/patient seed data.** Seed one documented demo patient account for teacher presentation.
- [ ] **Step 4: Run the auth and seed tests**; verify duplicate registration is rejected and seed reruns preserve registered accounts.

### Task 3: Doctor, appointment, queue, and notification APIs

**Files:**
- Create: `server/routes/doctors.js`, `appointments.js`, `notifications.js`
- Create: `server/services/queue.js`
- Create: `tests/appointments.test.cjs`, `tests/queue.test.cjs`, `tests/notifications.test.cjs`
- Modify: `server/app.js`, `server/models/Doctor.js`, `server/models/Appointment.js`, `server/models/Notification.js`

**Interfaces:**
- `GET /api/doctors` returns safe doctor profile fields, current status, OP state, fee, schedule, rating, and queue count.
- `GET /api/appointments` returns only the authenticated patient's appointments; `POST /api/appointments` books an appointment.
- `POST /api/appointments/:id/cancel`, `/reschedule`, and `/check-in` enforce the design's appointment rules.
- Booking is accepted only when a doctor is `Available` or `In OP`; `In Consultation`, `On Break`, and `Unavailable` doctors are not bookable in this demo.
- `GET /api/queue/:doctorId` returns token, position, and estimated wait for the authenticated patient's queue entry.
- `GET /api/notifications` and `PATCH /api/notifications/:id/read` are patient scoped.
- Doctor status changes update the shared Doctor document and create patient notifications when relevant.
- Fictional Admin/Doctor views use explicitly named `/api/demo/*` endpoints: `GET /api/demo/state?view=admin|doctor`, `PATCH /api/demo/doctors/:doctorId/status` with `{ status }`, and `POST /api/demo/appointments/:appointmentId/consultation-complete` with `{ diagnosis, prescription, notes }`. These return/mutate fictional records only and do not grant patient-account access.

- [ ] **Step 1: Write failing tests** for doctor filtering/status reads, valid/invalid booking, future-booking cancellation/reschedule, OP-only check-in, ownership, FIFO queue position, concurrent token uniqueness, queue-position notifications, and notification read state.
- [ ] **Step 2: Run the targeted API tests** and confirm they fail at missing endpoints/behavior.
- [ ] **Step 3: Implement doctor/appointment/queue/notification and fictional demo-role routes.** Allocate queue tokens with an atomic MongoDB update; derive position from persisted check-in time and token. On check-in, notify patients whose queue position changes.
- [ ] **Step 4: Run all API state tests** against an isolated test database and confirm invalid actions leave stored state unchanged.

### Task 4: Patient sign-in, registration, and profile UI

**Files:**
- Create: `api-client.js`
- Modify: `index.html`, `app.js`, `style.css`
- Create: `tests/patient-auth-ui.test.cjs`

**Interfaces:**
- `api-client.js` exposes `apiRequest(path, options)` with same-origin credentials and consistent JSON/error handling.
- Patient welcome action opens login/register; successful auth sets the current patient from `/api/auth/session` and renders the portal.
- Registration form fields: name, email, password, age/date of birth, phone, allergies, conditions, and medications; sensitive health fields are optional.
- Logout clears the server session and returns to the patient login view.

- [ ] **Step 1: Write failing UI tests** for login/register form fields, server validation display, session restoration, patient-specific welcome, and logout.
- [ ] **Step 2: Run `node --test tests/patient-auth-ui.test.cjs`** and confirm missing UI/API integration failures.
- [ ] **Step 3: Implement the API client and patient auth/profile views** without exposing API secrets or reverting to localStorage persistence.
- [ ] **Step 4: Run UI tests** and verify invalid login, successful login, refresh session restore, and logout.

### Task 5: Patient doctor finder, appointments, and queue views

**Files:**
- Modify: `app.js`, `style.css`, `api-client.js`
- Create: `tests/patient-workflow.test.cjs`

**Interfaces:**
- Patient doctor finder consumes `GET /api/doctors`, supports name/department/specialization/status filters, and displays complete doctor status plus queue count.
- Booking submits an appointment and refreshes appointment history and notifications.
- Patient appointment views show date/time, doctor, department, reason, and status, with permitted cancel/reschedule actions.
- Patient queue view consumes the API queue response and refreshes doctor/queue data every 10 seconds while active; polling is stopped when leaving the portal.

- [ ] **Step 1: Write failing workflow tests** for doctor availability display, filtering, appointment list/book/cancel/reschedule, OP-gated check-in, queue token/position, notification list, and polling cleanup.
- [ ] **Step 2: Run `node --test tests/patient-workflow.test.cjs`** and confirm the portal does not yet meet those expectations.
- [ ] **Step 3: Implement the patient doctor finder, appointment and queue views, notification panel, and bounded 10-second refresh.** Keep status labels textual and readable on narrow screens.
- [ ] **Step 4: Run patient workflow tests** and verify each displayed change is sourced from the API rather than localStorage.

### Task 6: Medical records and shared Doctor/Admin workflow

**Files:**
- Create: `server/routes/records.js`, `tests/records.test.cjs`, `tests/shared-workflow.test.cjs`
- Modify: `app.js`, `server/app.js`, `server/routes/doctors.js`, `server/models/MedicalRecord.js`

**Interfaces:**
- `GET /api/records` returns the authenticated patient's read-only visit summaries and prescriptions.
- `POST /api/demo/appointments/:appointmentId/consultation-complete` writes a medical record and prescription, completes the appointment, updates patient state, and creates a notification.
- Admin/Doctor demo actions update shared doctor status, appointments, and queue through the API; private patient fields remain excluded from patient-facing responses unless owned by the session.

- [ ] **Step 1: Write failing tests** for patient-owned records, cross-patient denial, doctor consultation completion, record/prescription persistence, and synchronized Doctor/Admin/Patient status.
- [ ] **Step 2: Run `node --test tests/records.test.cjs tests/shared-workflow.test.cjs`** and confirm expected missing behavior.
- [ ] **Step 3: Implement patient record APIs and connect existing Doctor/Admin patient-related actions to MongoDB.** Keep emergency/ambulance-only teaching structures available in the browser state.
- [ ] **Step 4: Run shared workflow tests** and verify a consultation appears in the patient's portal after completion.

### Task 7: End-to-end verification and run documentation

**Files:**
- Modify: `README.md`, `package.json`, `.env.example`
- Create: `tests/e2e/patient-journey.test.cjs`
- Modify tests only where required by the final integrated API

- [ ] **Step 1: Write the end-to-end test** for registration → login → doctor search → booking → check-in → queue refresh → consultation completion → patient record/notification → logout/login, plus a second patient's isolation check.
- [ ] **Step 2: Run the E2E test** and confirm it fails before final integration is complete.
- [ ] **Step 3: Implement README setup instructions** for VS Code, local MongoDB, `npm install`, `.env`, seed, `npm run dev`, demo credentials, and optional Atlas URI.
- [ ] **Step 4: Run `npm test` and `npm run test:e2e`** against an isolated local Mongo database; verify persistence after server restart and reset/seed behavior.
- [ ] **Step 5: Check the Patient Portal at desktop and narrow mobile widths**; confirm doctor status, queue labels, form errors, notifications, and empty states remain readable.
