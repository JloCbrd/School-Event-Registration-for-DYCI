# CampusPass

School Event Registration for Dr. Yanga's Colleges, Inc. Built with Angular for Professional Elective 2 (Group 4: FormArray).

Students register themselves or their whole group in one form. Once an organizer confirms the registration, each participant sees a ticket pass with a QR code in **My tickets**. At the entrance, the organizer scans the QR code with the laptop camera (or types the pass code) to check them in. No more encoding students by hand.

## Requirements

- Node.js 22 or newer
- npm (comes with Node.js)

## Run it

```bash
npm install
npm run dev
```

`npm run dev` starts two things at once:

| What | URL |
| --- | --- |
| Angular app | http://localhost:4200 |
| Mock API (json-server) | http://localhost:3000 |

Run them separately if you prefer: `npm run api` in one terminal and `npm start` in another.

To restore the sample data: stop the API, run `npm run api:reset`, then start it again.

Run the unit tests: `npm test`

## Sign in (demo)

The first screen asks who is using the app. There is **no password**: the role is only saved in the browser so the right pages appear. A real system would check school accounts on the server.

| Role | How to sign in | Try with |
| --- | --- | --- |
| Student | Enter a name and email | `maria.manalo@example.com` (confirmed ticket CP-0042) or `rico.agustin@example.com` (pending) |
| Organizer | Click "Continue as organizer" | |

Use **Switch user** at the bottom of the sidebar to change roles.

## Pages

| Route | Who | What it does |
| --- | --- | --- |
| `/` | Everyone (signed out) | Landing page: what CampusPass does, live numbers, next events |
| `/sign-in` | Everyone | Choose Student or Organizer |
| `/my-tickets` | Student | My registrations and their status. QR tickets appear once confirmed. Cancel a pending registration |
| `/events` | Both | Search and filter events. Organizers also create, edit, delete |
| `/register` | Both | **FormArray** registration (individual or group) |
| `/dashboard` | Organizer | Totals, next event, status breakdown, recent registrations |
| `/registrations` | Organizer | Search, filter, change status, view tickets, edit, export CSV, delete |
| `/registrations/:id/edit` | Organizer | Edit a saved registration: its participants are loaded back into the **FormArray** |
| `/check-in` | Organizer | Scan a QR code with the camera, or type the pass code |
| `/lab` | Both | The small FormArray experiment we built first |

Pages are protected with a route guard (`core/guards/role.guard.ts`). A student who opens `/dashboard` is sent back to My tickets.

## Business rules

- A registration starts as **Pending**. Only **Confirmed** registrations can check in.
- Cancelled registrations free their slots. Reopening one is blocked if the event no longer has room.
- An event cannot take more participants than its capacity.
- The same email cannot be registered twice for the same event (also checked inside the form).
- Events that already started do not accept registrations. An event with registrations cannot be deleted.
- Students only see QR tickets after an organizer confirms. A student sees every pass of a registration they submitted, and only their own pass in a registration someone else submitted (matched by email).
- When a registration is edited, saved participants keep their pass codes. New participants get new codes. Checked-in participants cannot be removed.

## Where the FormArray is (for the defense)

| File | What to explain |
| --- | --- |
| `features/register/register.component.ts` | The `FormArray` of participants, adding and removing rows |
| `features/register/participant-form.ts` | `createParticipantGroup()`: the FormGroup for one row |
| `features/register/participant-row/` | Child component that receives one row's FormGroup as an input |
| `features/register/register.validators.ts` | Array-level validators: duplicate emails and capacity |
| `features/register/register.component.ts` → `fillForm()` | Edit mode: `clear()`, then one `push()` per saved participant |
| `features/register/register.validators.spec.ts` | Unit tests for the validators and rows (`npm test`) |
| `features/lab/` | The first experiment: FormArray of FormControls, then of FormGroups |

## QR scanning

The Check-in page has a **Scan QR** button. It opens the camera with `getUserMedia` and reads each frame with the [jsQR](https://github.com/cozmo/jsQR) library (`shared/components/qr-scanner/`). The QR code holds the pass code, so a scan runs the same check-in as typing it.

- The camera only works on `http://localhost` or an `https://` address. Run the app on the laptop and scan the ticket shown on a phone.
- We used jsQR instead of the browser's built-in `BarcodeDetector` because `BarcodeDetector` is not available in Chrome on Windows or in Firefox.
- If the camera is blocked or missing, the page explains why and typing still works.

## Project structure

```
api/                    json-server data (db.json) and the reset script
src/app/
  core/                 models, services (HTTP), utilities
  shared/components/    reusable pieces: modal, ticket pass, badges, toasts...
  features/             one folder per page
src/styles/             global styles split by purpose (tokens, buttons, forms...)
```

Every component has its own `.ts`, `.html`, and `.css` file.

## Sample data

`api/db.json` holds 10 events and 25 registrations (163 participants). Sample registrations were encoded by organizers, so students find them by their participant email. Pass codes look like `CP-0001`. In the check-in page you can type only the number, for example `42`.
