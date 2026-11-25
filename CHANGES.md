# Changes in this update

Use this list for the documentation (topic mapping, exploration report, AI disclosure).
Changes were drafted with AI assistance (Claude) and must be tested and understood by every member.

## New features

| Feature | Files |
| --- | --- |
| Demo sign-in with two roles (Student, Organizer) | `core/services/auth.service.ts`, `features/sign-in/` |
| Route guards per role | `core/guards/role.guard.ts`, `app.routes.ts` |
| Sidebar links change by role, Switch user | `app.component.*` |
| Student dashboard: My tickets (QR shows only after confirmation, cancel a pending registration) | `features/my-tickets/` |
| Edit a saved registration with the FormArray (keeps pass codes, new rows get new codes) | `features/register/register.component.*`, `core/services/registration.service.ts` (`update`, PUT) |
| Camera QR scanning at check-in (jsQR) | `shared/components/qr-scanner/`, `features/check-in/` |
| FormArray experiment page | `features/lab/` |
| Unit tests (Vitest, `npm test`) | `features/register/register.validators.spec.ts`, `core/utils/pass-code.spec.ts` |

## Fixes

- `window.confirm()` replaced with the app's own `app-confirm-dialog` when switching Group to Individual.
- `valueChanges.subscribe()` now uses `takeUntilDestroyed()`, so it unsubscribes when the page closes.
- Checked-in participants cannot be removed while editing.
- Sample event renamed to "Foundation Week Fun Run" (Nutrition Month is in July).
- Events page hides create, edit, and delete buttons from students.

## New packages

- `jsqr`: reads QR codes from camera frames.
- `vitest`, `jsdom` (dev only): run the unit tests.

## Known limitations

- Sign-in has no password and no server check (json-server cannot do real authentication).
- Camera works on `localhost` or HTTPS only. Use the laptop webcam to scan a ticket shown on a phone.
- Students are matched to tickets by email, so a typo in the email hides the ticket.

## Update 2: organizer and student polish

| Feature | Files |
| --- | --- |
| Pending badge on the Registrations link (uses `GET /registrations?status=Pending`) | `registration.service.ts`, `app.component.*` |
| "Registered" button on events the student already joined | `features/events/` |
| Confirmation dialog before cancelling a registration | `features/registrations/` |
| Print or save tickets as PDF from My tickets | `features/my-tickets/` |
| FormArray lab link and route for organizers only | `app.component.html`, `app.routes.ts` |
| Bulk confirm with checkboxes (requests sent together with `forkJoin`) | `features/registrations/` |
| Check-in beeps (Web Audio API) and a pop animation, with a sound toggle | `core/utils/feedback-sound.ts`, `features/check-in/` |
| Pagination, 10 rows per page; filters reset to page 1 (`linkedSignal`) | `features/registrations/` |
| Status dropdown shows the saved status after a refresh (`[selected]` on each option) | `registrations.component.html` |

## Update 3: landing page

| Feature | Files |
| --- | --- |
| Public landing page at `/` (hero with sample ticket, live numbers, features, how it works, next 3 events with slots per event, call to action). Signed-in users are sent to their home page instead. | `features/landing/`, `app.routes.ts` |
| "Back to home" link on the sign-in page | `features/sign-in/` |
