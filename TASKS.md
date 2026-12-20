# Tasks: booking integrity, choosing spots, map-in-time, time travel

Status: `[x]` done, `[ ]` open. Each task lists the test that proves it.
Pure logic goes in `js/core/schedule.js` and `js/core/booking.js` (tested in Node); page code only calls it.

## A. Booking integrity (business rules)
- [x] A1. **No overlapping bookings on one bay.** Every booking path checks the bay is free for the whole window
      (30 min buffer between bookings on the same bay). *Test: schedule `overlaps`; e2e: second booking on same bay refused.*
- [x] A2. **One car, one place at a time.** The same plate cannot hold two bookings whose times overlap, on any bay;
      back-to-back is fine. *Test: `conflictFor`.*
- [x] A3. **A car already inside** cannot book a stay that starts within 30 minutes. *Test: `carInsideBlocks`.*
- [x] A4. **At most 5 upcoming bookings per person.** *Test: `limitReached`.*
- [x] A5. **Overstay: the next driver still gets a bay.** If a car stays past its time and the next booking on that bay
      is about to start (15 min lead), the new booking is moved to another free bay of an allowed type and its owner is
      told; if none is free it is flagged for the admin. *Test: `blockedBookings`, `overstayers`; e2e.*
- [x] A6. **Admin sees overstays** (cars past their booked time) in "Cars in the lot", and the activity log records moves.
- [x] A7. **Users cannot claim special needs.** Accessible / EV need comes from the car's registration, not a form field. *Test: `needsFor`.*

## B. Choosing a spot
- [x] B1. Booking dialog lists every bay the person may take for that time (best first) and lets them pick one by chip.
- [x] B2. Booking dialog shows the **map at the booking time**; free allowed bays are clickable, others dimmed.
- [x] B3. **Type filter** (All / Regular / EV / Accessible / VIP). Locked types are shown, greyed, with the reason
      (VIP role, disability permit on the car, electric car).

## C. Seeing the map at a time
- [x] C1. Map can be drawn **at a chosen time** (bookings and expected departures). *Test: `statusAt`.*
- [x] C2. Parking-spots page has a "show at: now / +1 h / +2 h / +4 h / pick time" bar and a banner when not showing now.
- [x] C3. In "My bookings" (and the admin table) the **spot is a button**: opens the map at that booking's time with the bay highlighted.
- [x] C4. Booking confirmation has a "show on map" button for the same view.

## D. Time simulation
- [x] D1. Simulated time never goes before real time (offset >= 0), also for old saved data. *Test: `shiftOffset`, `offsetForTarget`.*
- [x] D2. **Move forward and back**: header clock opens a time-travel dialog (+-15 min, +-1 h, +-1 day, pick date/time, back to real time).
- [x] D3. Same controls on the dashboard (admins) and the admin page, all through one function.
- [x] D4. Going back **undoes** automatic no-shows that no longer apply. *Test: `noShowDue`, e2e.*
- [x] D5. Clock shows when it is ahead of real time and offers a one-click return.

## E. Quality
- [x] E1. Tests written first for all pure logic above; browser-flow checks for the rest.
- [x] E2. Strings in English and Georgian; README updated; TASKS.md ticked.

## F. Review hardening (whole-project review)
- [x] F1. **A user cannot claim a role, a special need or someone else's car.** Found in review: the booking form's
      "Spot need" select and the chat ("book an accessible spot") let a user book an accessible bay without a permit.
      `reserve()` now fixes role and needs from the directory and the car record, and refuses a car registered to
      somebody else. The select is admin-only. *Test: `operations.test.js` "a user cannot claim..."; browser check.*
- [x] F2. **Every booking path validates itself.** `reserve()` runs `Booking.validate` (no past starts, 30 min - 12 h,
      within 7 days) instead of trusting the caller. *Test: `operations.test.js`.*
- [x] F3. **The seeded demo day never has a car arriving in the future.** *Test: `seed.test.js`.*
- [x] F4. **Damaged saved data cannot crash the app**: `load()` checks every part the code indexes into. *Test: `seed.test.js`.*
- [x] F5. **Admin-only controls are a table** (`ADMIN_CONTROLS` in `access.js`, `Access.adminActionFor`) and the admin
      functions re-check the role with `allow()`. *Test: `access.test.js`.*
- [x] F6. **Fees**: a staff stay no longer returns `-0`; the billing cap is a named constant. *Test: `tariff.test.js`.*
- [x] F7. Structure: one click handler per screen instead of one 300-line `if` chain; long HTML split into small
      functions; one bay-status function; the camera code moved to `js/views/camera.js`; core code no longer sets the
      page's route. *Test: `structure.test.js`; before/after browser comparison of every screen and click.*
- [ ] F8. Not done: the screens (`js/views/`, `js/ui/`) have no automated DOM tests (no dependency allowed); they were
      compared before and after refactoring in a headless browser instead.

## G. Header, floating assistant, responsive layout
- [x] G1. **Assistant is a floating button + chat panel** at the bottom right of every screen (no longer a menu screen);
      full-screen sheet on phones; Esc closes it. *Test: `layout.test.js`, `access.test.js`.*
- [x] G2. **Header redesigned**: one row at every width; account chip with initials opens a menu (name, e-mail, role,
      Sign out); simulated-clock tag only for admins. *Test: `layout.test.js`, `utils.test.js` (initialsOf).*
- [x] G3. **Responsive fixes**: sidebar sticks under the real header height; content centred (no empty strip);
      room under content for the button; map min-width 520px. *Test: `layout.test.js`; screenshots 360-1900px.*
- [x] G4. **Second polish round**: centred "+" button; header with one language button, read-only time and an amber
      avatar ring for admins; the brand never truncates; simulated-time controls moved from a dialog to a dashboard
      panel; lot map asphalt lighter and the aisle about 2/3 as tall; footer no longer under the sidebar.
      *Test: `layout.test.js`, `lot.test.js`, `schedule.test.js`.*
- [x] G5. **Third polish round**: map-at-time is a day + time bar (max one week) on the dashboard and the spots page,
      with its own banner; the header clock jumps admins to the time panel; one select arrow with room;
      "Show route" and "Reserve this spot" side by side; reservations page no longer leaves an empty grid column.
      *Test: `booking.test.js` (viewTime), `layout.test.js`, `schedule.test.js`.*
- [x] G6. **Fourth round**: own dropdown list for every select (always opens under its button, past times disabled);
      start times are quarter-hour lists (map bar, reservation form, booking dialog); the booking dialog can change the
      car, the day, the start time and any length in half-hour steps; header clock removed (admin chip while the clock is
      ahead); the simulated clock no longer survives a reload (it made the whole app show a wrong time);
      the duplicate "Reserve now" card is gone from the reservations page.
      *Test: `booking.test.js` (timeSlots, durationOptions, atDayTime), `layout.test.js`; browser smoke run.*
- [x] G7. **Plate reading on the reservation form**: "Read the plate from a photo" (upload, crop, neural network)
      fills the plate field; the camera code is now reusable (`GATE_CAM`, `FORM_CAM`, `readFromCamera`). The gate
      keeps its own reader. Also fixed: our dropdown no longer triggers the browser's list through its `<label>`.
      *Test: `layout.test.js`; browser smoke run of both readers.*
- [x] G8. **Plate format check on photo reading**: the reader keeps its position rule (letters at 1, 2, 6, 7; digits at
      3-5); when it does not find 7 characters the panel says "Not a valid plate" with what was found, and the
      reservation form does not fill the field. (A first version re-read the characters with no rule and rejected
      good reads where A looks like 4; that was removed.) *Test: `utils.test.js` (`plateIssue`).*
- [x] G9. README rewritten to match the app as it is now.

## H. Whole-project review: no-shows, overstays, contact with drivers, conditions
- [x] H1. **Control room** (admin): every parked car with time left / time over, every booking still to arrive
      (upcoming / soon / late with its hold-until time and the AI's chance of lateness), today's no-shows.
      *Test: `board.test.js`; browser run.*
- [x] H2. **Overstays are acted on**: reminder 15 min before the end, message at the end, log entry, an
      "Ask to move" button. *Test: `messages.test.js`.*
- [x] H3. **No-shows**: "we are holding your bay" message, release message, early release by staff, and a gate
      note when the car turns up after the release. *Test: `messages.test.js`, `operations.test.js`.*
- [x] H4. **Messages** (call centre by message): drivers write to staff, staff answer; the assistant understands
      "talk to staff" and "I am running late" (+15 min hold, once). Limits against flooding; a driver reads only
      their own thread. *Test: `messages.test.js`, `access.test.js`, `nlp.test.js`.*
- [x] H5. **Stay longer** (+30 / +60 / +120 min) with bay, car and 12 h checks. *Test: `messages.test.js`.*
- [x] H6. **Bug: cancelling did not check the status**: a finished or used booking could be turned into
      "cancelled". Now `cancelReservation()` only cancels a booking that is still "booked". *Test: `messages.test.js`.*
- [x] H7. **Bug: the optimizer moved bookings without telling their owners.** They now get a notice. *Test: `messages.test.js`.*
- [x] H8. **Bug: exam day was collected and shown but never used by the forecast, and rain hardly moved it.** The
      k-NN now has (weekday, hour, rain, exam day) with distances that let those two matter; the simulator uses
      exam day too. *Test: `conditions.test.js`.*
- [x] H9. **Bug: today's weather was applied to bookings and forecasts for any day.** Conditions are for today
      only; other days use the averages. *Test: `conditions.test.js`.*
- [x] H10. **Where weather and exam day come from**: an admin-only "Conditions today" card on the dashboard
      (it used to be on the Administration page while the AI lab told the admin to use the dashboard), the
      "Arrival risk by time of day" table (weather x time of day x exam day), and one short hint line for users.
- [x] H11. **AI lab text matches the app**: neural network "14 fonts, about 4,000 samples" (it said 5 fonts and
      1,200), the ML card has an exam-day switch, the Bayesian card says where its inputs come from.
- [ ] H12. Not done on purpose: real telephone/SMS/e-mail (simulated by messages), automatic towing or fines for
      overstays, closing-time rules for cars left overnight, DOM tests for the screens (checked by a scripted
      browser run instead).

## Round I: review of the whole app

- [x] I1. **Bug: the photo-upload buttons could not be reached with the keyboard** (the file input was `hidden`).
      Now a visually hidden input with a focus ring on its label. *Test: `accessibility.test.js`.*
- [x] I2. **Dialogs**: Tab stays inside, the dialog is named by its heading, and focus returns to the control that
      opened it. *Test: `accessibility.test.js`.*
- [x] I3. **Navigation by keyboard**: skip link, `aria-current` on the open screen, focus moves into a newly opened
      screen, the map is a group (it was an image, which hid the bays that are buttons). *Test: `accessibility.test.js`.*
- [x] I4. **Loading and disabled states**: a skeleton while a plate is read and while the network trains; the
      readers, *Test a character*, *Retrain* and *Optimize allocation* are disabled with a tooltip saying why.
- [x] I5. **Bug: the AI lab's optimizer card was empty until the Reservations screen had been opened once.**
      Both screens now build it from `optSummaryHTML()`.
- [x] I6. **Admin rule**: `admitTypedPlate` and `quoteTypedPlate` now start with `allow('gate')` like the rest.
      *Test: `accessibility.test.js`.*
- [x] I7. **Dead code removed**: 14 unused translation keys (both languages), `tagOf`, `.g3`, the `threadOf`
      alias, a copy of `kpiHTML` in the admin screen, a hard-coded "OK". *Test: no unused key (`accessibility.test.js`).*
- [x] I8. **Text matches the code**: the optimizer's clash rule is a penalty (100), not a hard constraint; the
      network card mentions the reservation form and the lean (shear) used in training; README: walk-in rule,
      "remember me" limit, keyboard section.
