# PulsePoint — Intelligent Emergency Response & Resource Allocation System

PulsePoint is a fictional classroom DSA project: a centralized emergency response platform that maps operational activities to suitable data structures. It combines an emergency operations dashboard with a MongoDB-backed patient portal. It is a software demonstration only; do not enter real patient information or use it for healthcare or dispatch decisions.

## Project folders

- `frontend/` — dashboard, patient portal, staff sign-in, styles, and browser scripts
- `backend/` — Node.js server, MongoDB API and models, seed script, tests, and C DSA program
- `docs/` — project design and implementation notes
- `package.json` and `.env.example` — root setup files

## Run the dashboard in VS Code

### 1. Start MongoDB

Open a VS Code terminal in this project folder and start the local MongoDB server:

```sh
mkdir -p data/mongodb
mongod --dbpath ./data/mongodb --bind_ip 127.0.0.1 --port 27017
```

Keep that terminal open. The database files stay in the ignored `data/mongodb` folder. If MongoDB Community Server is not installed, install it before continuing. Atlas is also supported through `MONGODB_URI` in `.env`.

### 2. Configure and run PulsePoint

Open a second VS Code terminal in the project folder:

```sh
cp .env.example .env
npm install
npm run dev
```

Open the address printed in the terminal, normally [http://localhost:3000](http://localhost:3000). The server connects to MongoDB, creates the fictional sample data if needed, and serves both dashboards and the API. Do not open `frontend/index.html` directly or use Live Server; the MongoDB API must be running.

On this laptop, the installed MongoDB shell includes its official Node driver, so `npm run dev` can use that local driver if npm cannot reach the package registry. On another computer, `npm install` installs the declared driver normally.

To use Atlas, put the Atlas connection string in `.env` as `MONGODB_URI=...`. Keep `.env` private. `SESSION_SECRET` should be a long random value; it signs the local patient session cookie.

## Teacher demo accounts

The Patient Portal welcome screen contains a pre-seeded fictional login:

- **Email:** `demo.patient@pulsepoint.test`
- **Password:** `PulsePointDemo!2026`

Students can also create a fictional account. The demo patient already has a sample future appointment with a doctor. For a full walkthrough, sign in, browse doctors by department or status, open a doctor’s OP session in the Doctor dashboard, check in, call and complete the visit, then return to the portal to see the queue update, notification, visit summary, and prescription.

Admin and Doctor dashboards ask for the demo staff password before showing shared patient and appointment data. Choose the role on the sign-in page; the password defaults to `PulsePointStaff!2026` and can be changed with `DEMO_STAFF_PASSWORD` in `.env`. Admin can add fictional walk-in patients, while Doctor can manage OP flow and consultation summaries. Their separate eight-hour signed HTTP-only session does not replace or overwrite the patient portal session. This shared classroom password is only a demo gate, not production staff authentication. Fictional sample records include 18 doctors and more than 50 patient profiles.

## What the patient portal includes

- Patient account registration, sign-in, sign-out, and a signed HTTP-only session cookie
- Personal profile and optional demo allergies, conditions, and medication fields
- Search and filters for doctor name, department, specialty, and current status
- Doctor profile details, schedules, consultation fee, rating, initials avatar, and OP queue count
- Appointment booking, history, eligible cancellation/rescheduling, and OP-only check-in
- Per-doctor queue token, place in line, and estimated wait, refreshed every 10 seconds
- Patient-owned visit summaries, prescriptions, and in-app appointment/queue/availability notifications
- Shared Doctor/Admin demo status changes and consultation completion

Passwords are hashed with Node’s built-in scrypt. Patient credentials and portal records are not written to browser local storage. The existing emergency DSA demo saves only its fictional ambulance and hospital resource state in browser storage.

## DSA concepts to demonstrate

| Concept | Demonstration |
| --- | --- |
| Queue | Patient arrivals and each doctor’s FIFO OP queue |
| Priority queue | Binary max heap for fictional emergency severity |
| Emergency ward | Simulated beds for critical demo cases |
| Graph | Weighted road graph and Dijkstra ambulance route preview |
| Stack | LIFO undo for Admin demo actions |
| Hash table | Patient, doctor, and appointment ID lookup |
| Linked list | Patient visit-history traversal |
| Merge sort / binary search | Sorting and locating demo records |

The emergency route network and hospital operations are simulated. No clinical recommendations or real dispatch decisions are made.

## Tests

With MongoDB running, use:

```sh
npm test
npm run test:e2e
```

The tests cover account validation and ownership, doctor filtering, appointment rules, atomic queue tokens, notifications, records, shared Doctor/Admin/Patient flows, and the complete demo patient journey.

## C version

`backend/c/emergency_dsa.c` is a standalone terminal version of the core DSA demonstration:

```sh
cd backend/c
gcc -std=c11 -Wall -Wextra -pedantic emergency_dsa.c -o emergency_dsa
./emergency_dsa
```

In VS Code, open `frontend/` to show the graphical dashboard and `backend/c/emergency_dsa.c` with a terminal for the C DSA implementation.
