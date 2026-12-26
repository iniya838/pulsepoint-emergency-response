# PulsePoint MongoDB Patient Portal — Design

## Intent

Upgrade the classroom Patient Portal from a browser-local demo profile selector into a patient-facing portal with registration and login, persistent personal information, appointments, OP queue status, visit records, prescriptions, and in-app notifications. Use MongoDB through a small Node.js API so patient actions and doctor availability are shared by the Patient, Doctor, and Admin views.

## Goals

- Provide patient registration, login, logout, and a profile page backed by MongoDB. Store password hashes only; keep each patient's private data restricted to that account.
- Let patients browse doctors by name, department, and specialization; see current availability (Available, In OP, In Consultation, On Break, Unavailable), schedule, fee, rating, and per-doctor OP queue count.
- Book appointments with a date/time, doctor, department, and visit reason. Show appointment history and allow cancellation or rescheduling only while an appointment is still Booked and in the future.
- Allow check-in only when the doctor is in OP. Return a queue token, position, and estimated wait; show queue changes and the doctor's current state.
- Provide patient-owned medical record and prescription views, populated by consultation completion in the Doctor view.
- Add in-app notifications for bookings, cancellation/rescheduling, check-in, queue-position changes, and doctor availability changes.
- Keep doctor status, appointments, queue, patient record, and prescriptions synchronized across the three existing views.
- Preserve the C DSA program, existing emergency/ambulance teaching demo, and recognizable PulsePoint design. Keep all default records fictional and label the project as a classroom demo.

## Non-goals and safety boundaries

- This remains a local classroom prototype, not a production healthcare system. Never use real patient information or rely on it for clinical decisions.
- No medical diagnosis, triage advice, emergency dispatch, real appointment service, email/SMS notifications, payment, or claim of privacy/regulatory compliance.
- Patient accounts protect the local demo data from casual cross-account viewing; this project is not a security-certified patient-record product.
- Do not store plain-text passwords, database credentials, session secrets, or MongoDB URIs in source control or browser code.

## Approaches considered

1. **Local MongoDB by default, Atlas configurable by environment (selected).** Express serves the current static UI and API from one local process. Mongoose connects to `mongodb://127.0.0.1:27017/pulsepoint` by default; `MONGODB_URI` can point to an Atlas cluster later. This is the easiest classroom path on the current laptop, works without Atlas credentials, and avoids binding the project to one host.
2. **Atlas-only cloud database.** The same API could connect only to Atlas. This makes records available across computers but requires a cluster, account, network access, IP access configuration, and a secret connection string before the demo runs. It is not the default because those external setup details are not available yet.
3. **Keep browser storage and add a Mongo export.** This avoids changing existing workflows but does not provide actual login, shared state, or durable appointment/record synchronization. It does not meet the request.

## Product behavior

### Patient access and profile

- Replace the patient role's demo-profile selector with a login/register screen. New accounts use email and password; registration collects name, age/date of birth, phone, and optional medical information such as allergies and existing conditions.
- A successful registration logs the patient in and opens their portal. A patient may update their own contact and health-profile fields. The Admin and Doctor demo roles keep their existing view selectors, but their patient-related actions use the shared API.
- Include one clearly labeled fictional sample patient account for teacher demonstration. Document its demo-only credentials in the README; do not seed any real credentials.

### Doctor discovery and availability

- List the seeded fictional doctors with profile avatar, name and unique ID, specialization/department, qualifications, experience, consultation fee, rating, schedule, status, OP state, and current queue count.
- Search and filter by name, department, specialty, and status. Availability is fetched from the API when the portal loads and refreshed by polling every 10 seconds while the Patient Portal is open. Status text accompanies colors.
- Patient-facing booking can be submitted for an available doctor. A doctor who is currently in OP can be booked for a future time; booking never implies the doctor is available for an immediate consultation.

### Appointments and OP queue

- Patient home shows the next appointment and current queue state. Appointment history shows date/time, doctor, department, reason, and status.
- Booking creates a MongoDB appointment and an in-app notification. Check-in is available for a valid appointment only when the doctor's OP session is running; it assigns a per-doctor token and check-in time.
- Queue order is based on persisted check-in time, with a stable token tie-break. Position and estimated wait are derived from the current queue and refreshed with the same 10-second polling.
- Only future Booked appointments may be cancelled or rescheduled. Checked-in, in-consultation, and completed appointments cannot be changed from the patient portal.
- The Doctor view calls the next eligible checked-in patient and completes the consultation. Completion writes a medical record/prescription, updates the appointment and patient status, and creates a patient notification.

### Medical records and notifications

- Patients can view their own prior visit summaries, diagnoses, and prescriptions. Doctor-created records remain read-only in the Patient Portal.
- Notifications are in-app records with created time, category, and read state. The portal shows a compact recent list and unread count. No external delivery is attempted.

## Technical architecture

- Add a Node.js/Express server that serves `index.html`, `style.css`, and `app.js` and exposes same-origin `/api` endpoints. Use Mongoose models for Patient, Doctor, Appointment, MedicalRecord, Notification, and session storage.
- Use `express-session` with a Mongo-backed session store and an HTTP-only, same-site cookie. Hash passwords with bcrypt before storage. Validate inputs on the server; do not rely on browser-only validation or client-supplied patient IDs for authorization.
- Protect patient routes with the signed-in session and scope every patient read/write to the authenticated patient ID. Protect doctor mutation routes with the existing clearly labeled demo doctor role until a full staff-account workflow is requested.
- Use environment configuration: `.env.example` documents `PORT`, `MONGODB_URI`, and `SESSION_SECRET`; `.env` is ignored by Git. Default the database URI to the local MongoDB service; support Atlas by changing the URI without code edits.
- Keep patient-facing API operations explicit: register/login/logout/session, get/update profile, list doctors, list/book/cancel/reschedule appointments, check in/read queue, read records, and list/mark notifications. Doctor actions update doctor status and consultation records through the same API.
- Seed doctor catalog and fictional demo records idempotently. Never overwrite existing user registrations on app start. Provide a deliberate reset/seed command for classroom demo data that preserves or clearly warns before deleting registered accounts.
- Keep unrelated ambulance, hospital-capacity, and DSA-only state in the current client-side demo initially. Patient, doctor availability, appointment, queue, consultation, and notification data must come from MongoDB. Keep the data structures visible by building DSA demonstrations from API-returned records.

## Run experience

- The project will no longer run by opening `index.html` directly. A concise VS Code workflow will be `npm install`, start MongoDB, configure `.env` if needed, then `npm run dev` and open the local address printed by the server.
- README will explain local MongoDB start/stop, account registration, sample patient login, Atlas URI configuration, and the fictional-data boundary. Startup should fail with a clear message when MongoDB is unreachable rather than silently falling back to localStorage.

## Implementation and verification plan

- Add backend tests for registration/login/logout, password hashing, private profile and record ownership, appointment book/cancel/reschedule rules, OP-only check-in, FIFO token/position, doctor-status visibility, notifications, and Mongo persistence across server restart.
- Add browser-flow checks for registration → login → doctor search → book → check in → queue refresh → consultation completion → patient record/notification, plus logout/login and a second patient account isolation check.
- Check the existing admin and doctor screens still update the same Mongo-backed patient, doctor, and appointment data; keep emergency/ambulance/DSA navigation usable.
- Keep the existing client-side tests for doctor roster and patient selection, updating them only where the real login flow intentionally replaces demo profile selection.

## Calls made for this design

- Local MongoDB is the default because it is installed on this laptop and avoids requiring Atlas credentials before the teacher demo. The URI remains configurable for Atlas.
- In-app polling every 10 seconds provides near-real-time refresh without adding sockets or a hosted messaging service.
- Notifications stay inside the app; real email and SMS require separate external services and are outside this project.
- Existing Admin and Doctor role selectors remain demo-only; this request adds actual patient authentication and account ownership, not staff identity management.
