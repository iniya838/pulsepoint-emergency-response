# PulsePoint Patient-First Upgrade — Design

## Intent

Upgrade the existing PulsePoint hospital-management classroom demo into a more complete, approachable, and populated patient, doctor, and administrator experience. Patients should be able to register, find a clinician, book or join a queue, and review their demo records without depending on an administrator. Doctors should have a focused OP and consultation workflow. Administrators should be able to monitor the whole fictional hospital. The current DSA behavior and the standalone C program remain visible and usable.

## Goals

- Make patient self-service the default entry point, with quick actions for appointments, doctor search, walk-in registration, emergency assistance, appointment lookup, and queue status.
- Add a comfortable multi-step patient profile with validated contact and health-profile fields, a generated patient ID, completion status, and a confirmation state.
- Add a fast walk-in intake path separate from routine appointment booking. It creates a patient and token, assigns a suggested department from a transparent demo mapping, and points to a simulated desk/doctor. It must show a prominent emergency warning and must not present the heuristic as medical triage.
- Expand doctor discovery with search and filters for name, specialty, department, symptoms, current OP, availability, and consultation type; display useful doctor details and clear next actions.
- Add a guided appointment flow with department, doctor, available date/time slot, reason, confirmation, and cancel/reschedule for eligible bookings.
- Improve the patient home, queue, appointment, profile, medical-history, and prescription views using readable text, labeled actions, useful empty/error/success states, and mobile-friendly layouts.
- Improve the doctor home, OP control (start/pause/end), queue search/filter/sort, skip-with-confirmation, and one-screen consultation workspace with patient history, allergies, sample vitals, diagnosis, symptoms, notes, prescriptions, tests, and follow-up.
- Expand Admin overview with operational counts, department and patient-flow analytics, activity feed, and live doctor/queue status cards.
- Seed at least 18 fictional doctors, at least 50 fictional patients, and appointments distributed among booked, checked-in, waiting, in-consultation, completed, cancelled, and walk-in states so dashboards appear populated on first run.
- Preserve and connect the existing queue, priority heap, hash tables, linked history, graph, sorting, searching, undo, ambulance routing, and emergency ward workflows. Improve the DSA Center to show operations and comparison counts with records from the active demo state.
- Add an obvious reset-demo control and migrate existing localStorage data without unexpectedly discarding current user data.

## Non-goals and safety boundaries

- No production healthcare system, real patient records, clinical decision support, real triage, emergency dispatch, payment processing, or claims of legal/privacy compliance.
- No real authentication. Role and profile selectors are demo controls, not secure login. The same browser profile shares data through localStorage; this is not a multi-user database or cross-device synchronization.
- No remote service, backend, database setup, package installation, or dependency requirement. Keep the existing static HTML/CSS/JavaScript delivery and preserve the standalone C DSA project.
- Do not infer diagnoses or automatically assign clinical priority from symptoms. Any suggested department is illustrative and must be labeled as such; only a qualified person can make real care decisions.

## Approaches considered

1. **Keep the current static browser application (selected).** Extend the current `index.html`, `style.css`, and `app.js`, using localStorage and the existing page rendering and DSA classes. This preserves the VS Code-friendly, no-install demonstration and keeps the C implementation alongside it. It cannot provide secure accounts, shared multi-device records, or real-time synchronization between different users.
2. **Add a local server and database.** This could provide real authentication and persistent shared records, but would add setup and deployment complexity that conflicts with the existing classroom demonstration workflow. The user approved keeping the static no-install approach.

## Product structure and workflows

### Public welcome and patient self-service

Keep the existing welcome page and add a prominent “Need medical assistance?” group with direct actions. Patient registration is multi-step: identity/contact; optional health profile; review and confirmation. Validate required values and basic formats in the browser, generate the Patient ID, set a profile-completion percentage, and select the new profile in the Patient portal after success.

Quick walk-in/emergency intake is a short separate form for name, phone, age, reason/symptoms, optional existing ID, and demo severity. It immediately creates a temporary patient record, adds the patient to the proper simulated queue, generates a token, and shows the destination. It displays: “If this is a life-threatening emergency, seek immediate emergency medical assistance. Do not wait for online registration.” It does not claim to diagnose or clinically triage.

### Patient portal

The home page welcomes the selected demo profile and offers large labeled cards for Find a Doctor, Book Appointment, Walk-in Registration, My Queue, Medical Records, and Prescriptions. Smaller panels summarize the next appointment, current queue progress, doctor status, notifications/activity, and profile completion.

Doctor finder supports keyword/symptom text and filters that work together. Cards show avatar, qualifications, experience, fee, rating, department, OP/availability state, queue length, estimated wait, next demo appointment, and View Profile / Book / Join Queue actions. A profile view makes status and choices explicit.

Booking is a short step flow. Date and time slots are generated from the doctor's sample schedule and blocked when already occupied. Confirmation gives doctor, department, date/time, reason, and appointment ID. Duplicate active bookings for the same patient/doctor/slot are rejected with a clear message. A patient may cancel or reschedule only an eligible future booking.

My Queue shows token, doctor, department, people ahead, estimated wait, check-in state, and a privacy-conscious “currently being seen” indicator. Its visual sequence is checked in → waiting → your turn → in consultation → completed. Queue state is derived from the same per-doctor FIFO queue used by the doctor view and refreshes when a local demo operation changes it.

### Doctor portal

Dashboard emphasizes today's appointments, queue length, current consultation, completed consultations, emergency queue count, and OP status. OP controls are prominent: Start, Pause, End. Paused OP blocks new calls but preserves the queue. Doctor status and OP changes update the shared local demo state.

The queue supports search, status/priority filters, and sort by token, wait, or priority. Each row shows only the data needed for workflow and offers patient details, call-next, and skip. Skipping requires confirmation and moves the patient to the end of the regular FIFO queue while recording the action. Emergency priority stays governed by the existing priority heap.

Call-next opens a focused consultation workspace in the same view. It includes the patient's demo profile, allergies/conditions, previous linked-list history, medications, sample vitals, reason, and fields for symptoms, diagnosis, consultation notes, prescription, recommended tests, and follow-up. Saving completion updates the patient, appointment, doctor, prescription/record history, activity feed, and patient portal together. Advancing to the next eligible queue entry is one explicit action so the clinician-facing demo remains understandable.

### Admin portal

Keep current navigation and emergency operations. Expand overview counts to total patients, doctors on duty, active OP, today's appointments, queue waiting, and emergencies. Add compact charts implemented with native CSS/SVG (no external chart dependency) for department appointments/patients, daily inflow, appointment completion, wait distribution, and doctor availability. Add a status grid for doctors and queues plus the existing activity history. Retain patient registration, ambulance routes, beds, triage heap, emergency ward, records, undo, and reset.

### Demo data and persistence

Store richer fictional profile data, doctor details, appointments, queue tokens, and consultation records in the existing localStorage model. Seed 18–20 doctors and 50–60 patients with coherent IDs and valid references across departments and statuses. Mark seeded records as demo data; new user registrations should persist. Introduce a schema version and migration that adds new fields/defaults to existing saved records without erasing records. Reset Demo Data requires confirmation and restores the complete new seed set. A visible Demo Mode label reminds users that all records are fictional.

## DSA integration and visibility

- Keep `PatientQueue` as FIFO for each doctor and make enqueue, dequeue, front/peek, wait position, and skip-to-tail behavior visible in the workflow.
- Keep `PriorityQueue` as a binary max heap for emergency patients; render the actual heap shape, highlight the selected root, and show insertion/removal steps for a demo operation.
- Keep hash indexes for patient, doctor, and appointment IDs. Demonstrate lookup, insertion, bucket/collision, and comparison counts with the active dataset.
- Keep linked-list consultation history and expose the sequence of nodes for a selected patient.
- Keep weighted road graph and Dijkstra ambulance routing; add a department/referral graph and clear BFS/DFS traversal visualization.
- Use merge/quick/insertion sort where suitable for appointment schedules, queue waits, emergency priority, and doctor availability. Show selected algorithm and comparisons in demo mode.
- Add a search mode that distinguishes linear search on unsorted data from binary search on a sorted collection, and displays comparisons.
- DSA visual updates must correspond to the same actual operations that update portal records; they are not decorative, disconnected samples.

## Design and accessibility

Use the current soft white/teal visual identity, with stronger page hierarchy, more comfortable spacing, larger body text and touch targets, restrained status colors with text labels, clear focus states, and responsive layouts. Patient-critical actions use plain-language labels and confirmation/success messages. Do not rely on color or icon-only buttons. Forms have associated labels, inline validation messages, sensible required/optional marks, and keyboard-accessible dialogs. Existing design should be improved in place rather than replaced wholesale.

## Constraints and implementation calls left to the builder

- Keep static files and avoid external packages. Existing font CDN may remain, but layout must work if unavailable.
- Preserve current page routes and DSA class implementations where they already meet requirements; adapt data structures only as required to support new state and visible operations.
- Use fictional names and generated, non-identifying profile details. Do not write actual health data.
- Suggested department mapping is a keyword-to-department demo table with an explicit “suggestion only” label.
- Define simple sample vitals and availability slots for demo presentation; clearly mark them as fictional.
- Existing legacy data migration and seeded data should be distinguishable so a refresh does not overwrite user-created records.

## Acceptance workflow

The user explicitly requested an end-to-end workflow check. Before calling the work complete, exercise: patient registration → find doctor → book appointment or walk-in → join queue → doctor starts OP → consultation workspace → save prescription/diagnosis → complete consultation → verify patient history and Admin/Patient/Doctor views. Also check emergency priority, DSA display, persistence after reload, reset behavior, and responsive layout at a narrow screen width. Report any constraints that cannot be verified in the local static setup.
