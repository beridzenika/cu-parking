# CU Parking — prototype

A working prototype of the Caucasus University parking management web app (course project).
Plain HTML, CSS and JavaScript: **no build step, no server and no runtime dependencies**. Node is used only to
run the tests.

It manages one courtyard lot of 40 bays: a live map, bookings, the entry/exit gate with plate reading from
photos, time-of-day tariffs, a bilingual (Georgian / English) chat assistant, and seven AI methods that
really run inside the page.

> Everything runs in the browser and the data lives in the browser's `localStorage`. The sign-in flows
> demonstrate the design, but they are **not real security** (see [Real versus simulated](#real-versus-simulated)).

---

## Contents

1. [Run it](#run-it)
2. [Signing in](#signing-in)
3. [What each role sees](#what-each-role-sees)
4. [The screens](#the-screens)
5. [Booking a spot](#booking-a-spot)
   - [A visit from start to finish](#a-visit-from-start-to-finish)
6. [Plate reading from a photo](#plate-reading-from-a-photo)
7. [Using the keyboard, loading and disabled controls](#using-the-keyboard-loading-and-disabled-controls)
8. [Time controls](#time-controls)
9. [Business rules](#business-rules)
10. [The seven AI methods](#the-seven-ai-methods)
11. [Tests](#tests)
12. [Folder structure](#folder-structure)
13. [How the scripts fit together](#how-the-scripts-fit-together)
14. [Working on the code](#working-on-the-code)
15. [Real versus simulated](#real-versus-simulated)

---

## Run it

Open `index.html` in a browser. It also works from a simple local server:

```
python -m http.server 8000      # then open http://localhost:8000
```

- Fonts load from Google Fonts (the app still works offline with fallback fonts).
- Demo data is saved in the browser. **Reset demo data** (Administration screen, admin only) starts a fresh day.
- Light and dark themes (button in the header) and English / Georgian (the **EN / KA** button in the header,
  or the language switch on the sign-in screen).

## Signing in

The app is locked until you sign in. There are two separate flows.

### Students and staff (email + one-time code)

`js/auth/directory.js` is the seeder: the people who may sign in, with the plate of their own car.

| Email | Name | Role | Own car |
|---|---|---|---|
| nino.beridze@cu.edu.ge | Nino Beridze | student | GG-104-ST |
| levan.gelashvili@cu.edu.ge | Levan Gelashvili | student | DP-318-AA (accessibility permit) |
| mariam.tsiklauri@cu.edu.ge | Mariam Tsiklauri | student | ZX-901-QA |
| giorgi.kapanadze@cu.edu.ge | Giorgi Kapanadze | staff | LK-552-MM |
| ana.lomidze@cu.edu.ge | Ana Lomidze | staff | EV-220-EC (electric) |

- **Code:** no email is sent. Every login code is **`1111`** (`SEED_CODE` in `directory.js`).
- An email that is not in the seeder is told it is not registered and gets no code step.
- The code expires after 5 minutes; "send again" waits 30 seconds; 5 wrong codes lock that email for
  5 minutes (the lock survives reloads).
- **Remember this device** (ticked by default) keeps you signed in for 30 days; unticked, until the browser
  closes (and 12 hours at most).

### Administrators (username + password)

On the sign-in screen choose **Administrator sign in**.

| Username | Password | Name |
|---|---|---|
| `admin` | `CuAdmin#2026` | System Administrator |

- Admins are seeded in `js/auth/admin-seed.js`, which stores only a **salted SHA-256 hash**, never the
  password. Add one with `node tools/hash-password.js <username> "<Full Name>" "<password>"` and paste the
  printed line into the list.
- Stricter than the student flow: no "remember me" (the session ends when the browser closes, and after
  8 hours at most), 5 wrong passwords lock the username for 10 minutes, and a wrong username and a wrong
  password give the same message (no account probing).

## What each role sees

Rules live in `js/auth/access.js` and are enforced **in code**, not only by hiding buttons: the click dispatcher
refuses an admin-only control for anyone else, and each admin function starts with `allow('action')`.

| | Normal user (student / staff) | Administrator |
|---|---|---|
| **Screens** | Dashboard, Parking spots, Reservations, Messages | those plus Control room, Entry / exit, Tariffs, AI lab, Administration |
| **Map** | each bay's status; their own car/booking outlined in yellow | plates, fees and every booking in tooltips and bay details |
| **Bookings** | their own cars only; role and special needs fixed from the directory and the car record (no choosing VIP) | any registered car, any role/need, check-in, cancel, the optimizer |
| **Money** | an *estimate* in the booking dialog; "paid / upcoming" in their own list | tariffs, revenue, fees of every car |
| **Time** | can look at the map at a later time | moves the simulated clock |
| **Assistant** | looks up / cancels only their own cars and bookings; "talk to staff" and "I am late" | same, plus a "how it understood you" panel |
| **Messages** | their own conversation with staff and their reminders | every conversation; answers, quick replies |
| **Stay longer** | +30 min / +1 h / +2 h on their own bookings, if the bay is free | any booking |

A user who types `#gate`, `#ai`, `#tariffs` or `#admin` in the address bar is sent back to the dashboard.
Each person gets their own assistant chat history, so one person cannot read another's on a shared browser.

## The screens

**Header** — logo and name (never shortened), language button, theme button and an **account chip**
(initials and name) that opens a small menu with the full name, e-mail, role and *Sign out*. An administrator's
avatar has an amber ring. While the simulated clock is ahead of real time, admins also see a
"Simulated +Nh" chip that jumps to the time panel.

**Assistant** — a round **+** button at the bottom right of every screen opens the chat panel (full screen
on phones; `Esc` closes it). It understands Georgian and English: free places, prices, the forecast
("how busy will it be"), where a car is, booking ("book a spot tomorrow at 10", which opens the booking
dialog) and cancelling. Quick-question chips sit above the input.

| Screen | Who | What it does |
|---|---|---|
| **Dashboard** | everyone | free / occupied / reserved counts, today's entries, a live lot map (with the *map at a time* bar), the occupancy forecast against what really happened, the next bookings. Users also get the one-click **Reserve now** card. Admins also get the **Conditions today** card (weather and exam day: where those inputs come from) and the **Arrival risk by time of day** table. |
| **Parking spots** | everyone | the full map with filters (spot type, status), the *map at a time* bar, click a bay for its details **and its route** (drawn straight away, with the dotted walk to the building: staff and VIP use the side doors beside the tower, everyone else walks out through the car entrance and 200 m round; admins see both), and **Reserve this spot** (users). |
| **Reservations** | everyone | the booking form (with plate reading from a photo), the list of bookings (a user's own; everyone's for an admin, with names, roles, AI predictions and check-in) with *cancel* and *stay longer*, and the optimizer (admin). |
| **Messages** | everyone | a driver's conversation with staff (replies and automatic reminders); for staff, the inbox of every conversation. |
| **Control room** | admin | what is happening in the lot: every parked car with time left or time over, every booking still to arrive (on time / soon / late), today's no-shows; buttons to *ask to move*, *message*, *release the bay*, *go to the gate*. |
| **Entry / exit** | admin | the gate console: read a plate from a photo (or generate a test photo), the rule base decides *admit / confirm / deny*, the route is drawn, exit shows the fee and takes payment. |
| **Tariffs** | admin | hourly price by time band, role multipliers, grace period, a day-band chart and a fee calculator. |
| **AI lab** | admin | one card per AI method: where it is used, how it works and a live demo. |
| **Administration** | admin | revenue today, the **simulated clock**, simulate 30 min of traffic, the activity log, reset demo data. |

## Booking a spot

Every way of booking ends in the same two-step dialog (`js/views/booking.js`), so **nothing is booked until you
confirm**.

1. **Review** — change the **car** (type or pick a plate), the **start** (the *Now / in 30 min / 1 h / 2 h*
   shortcuts, or any day and time from two lists) and the **length** (1–4 h buttons, or any length from 30 min
   to 12 h in half-hour steps). Pick a spot (the suggested one, the other free ones as buttons, or click a
   highlighted bay on the map, drawn *as it will be at that time*), filter by spot type, and see the price.
   "Not now" books nothing.
2. **Booked** — a "You are booked!" screen with the spot, time and price, **Show route**, and a link to
   **My bookings** (the new booking is highlighted).

Ways in: the **Reserve now** card on the dashboard (one click: now, 2 h), **Reserve this spot** on a free bay,
the **booking form** on the Reservations screen (plate, date, start, hours, with a live preview of the
suggested bay and the price, and for admins the AI's lateness prediction), and the **assistant**.

**Start times** are lists in quarter hours. Times that have already passed stay in the list but are
**disabled**, so they cannot be chosen. The start list on the form also has **Now**, which follows the clock.

### A visit from start to finish

Staff (the administrator) run the gate; drivers never press anything at the barrier.

1. **Book** (user or admin). The bay is held from 30 min before the start until the end.
2. **Arrive.** The operator opens **Entry / exit**, reads the plate from a photo (or types it) and presses
   *Register entry*. The rule base compares the arrival with the booked time (early / on time / late), uses the
   booked bay if it is free (otherwise another allowed one), draws the route, and the booking becomes *arrived*.
   An entry is accepted from 3 hours before the start until the booking ends.
3. **Stay.** The control room shows the car with its time left. **15 minutes before the end** the driver gets a
   message; **when the time is up** they get another one and the log records the overstay.
4. **Leave.** The operator presses *Register exit*, the fee is computed from the time actually parked (so
   overstaying costs more) and, after the simulated payment, the bay is free and the booking *completed*.

What can go wrong, and what the app does:

| Situation | What happens |
|---|---|
| The driver **does not arrive** | When the start passes, the driver gets "we are holding your bay until HH:MM". The hold is 10 to 30 min (longer when the Bayesian network expects lateness: bad weather, rush hour). Then the booking is **released automatically** (*no-show*), the driver is told, it is logged and the driver's reliability drops. Staff can also **release the bay early** in the control room. |
| The driver is **late but tells us** | "I am running late" (Messages button, or tell the assistant): the hold grows by 15 min, **once**; staff see the message. |
| The driver arrives **after the release** | The gate says the booking was released and treats the car as a walk-in (its bay may be someone else's now). |
| The driver **stays too long** | Reminder at 15 min before, message at the end, red row in the control room. Staff press **Ask to move** (a message to the driver, logged). If the next booking on that bay is about to start, it is **moved to another free bay** and its owner is told (if none is free, it is flagged and retried). |
| The driver **needs more time** | *Stay longer* (+30 min / +1 h / +2 h) on their booking: allowed only if the bay and the car are free for the extra time and the booking stays within 12 h. An overdue stay is extended from now. |
| The driver **needs help** | They write to staff in **Messages** or tell the assistant ("I need to talk to staff"). Staff answer in free text or with a prepared sentence. There is no real telephone: this is the prototype's call centre, by message. A driver cannot flood the inbox (5 unanswered messages at most, 500 characters each). |
| A **walk-in** has no booking | A registered driver is admitted to any free bay nobody booked for the next 3 h; an unknown guest is turned away once the lot is 90 % full. They have no deadline and are marked "walk-in" in the control room. |
| The **optimizer** moves a booking | Its owner gets a notice with the old and the new bay. |

### Rules (`js/core/booking.js`, `js/core/schedule.js`, tested)

- A booking cannot start before the current minute, lasts 30 min to 12 h, and starts within the next
  **7 days** (today and the six days after it).
- **Spot types:** *VIP* is for VIP staff only, *Accessible* needs an accessibility permit on the car, *EV*
  needs an electric car. Types you may not book are shown but locked, with the reason. A user cannot claim a
  need or role: it comes from the car's record.
- **No overlaps:** a bay cannot be booked within 30 min of another booking on it, **one car cannot hold two
  bookings at the same time**, a car that is parked inside cannot start a booking sooner than 30 min from now,
  and a person has at most **5 active bookings**.
- **Overstay:** if the previous driver's time is up and the car is still there, a booking starting within
  15 minutes is **moved automatically** to the best other free bay and the user gets a notice (OK button).
  If no bay is free the booking shows "waiting" and is retried every tick.
- **Money:** nothing is charged when you book. The price shown is an estimate from the tariff; you pay when
  you leave, for the time you actually parked.
- Every booking path ends in `reserve()` (`js/core/operations.js`), which re-validates time, car, person and
  bay, so the form, the dialog and the assistant cannot grant more than the rules allow. It also stores the
  plate in its normal form (so `gg 104 st` and `GG-104-ST` are one car), refuses an unknown role or need, and
  sets the booking's id, status and creation time itself.
- **Tariff bands** are kept usable while an admin edits them: inside the day, at least one hour long, a price
  from 0 to 1000 ₾/h (`editBand()` in `js/core/tariff.js`). Gaps and overlaps between bands are still allowed
  but shown as a warning on the Tariffs screen.

## Plate reading from a photo

The same neural network reads plates in two places, for different jobs:

- **Reservation form** (everyone): open **Read the plate from a photo**, upload a picture of the car, optionally
  drag a box around the plate, press **Read plate**. A valid plate is put in the plate field (and fills the
  role and needs of a known car).
- **Entry / exit gate** (admin): the same reader, plus a test-photo generator; the result feeds the gate rules.

**Foreign, older and custom plates are allowed.** `AB-123-CD` is the usual Georgian format, but guests can be
international and people can have custom plates, so any 3 to 10 letters and digits (any alphabet) are accepted;
spaces and dashes are dropped (`abc 1234` = `ABC-1234`), see `normPlate()` in `js/core/utils.js`. A plate in another
format is never refused for its format: the reservation form asks the person to tick *"Yes, this plate is correct"*,
the gate shows *"are you sure?"* with a confirm button, and the booking dialog notes it. A car that is registered or
already has a booking is not asked again (`plateNeedsConfirm()` in `js/core/operations.js`, tested). Only text that
cannot be a plate (symbols, markup, too short or long) is rejected.

**Screen layout.** On a wide screen the photo and the reading sit side by side (the gate's Read card; the
booking form's reader stacks them because the card is narrower) and the photo is height-capped, so a read does not
need scrolling. On a phone everything stacks.

**Reading by position.** A Georgian plate is `AB-123-CD`: **two letters, three digits, two letters**. When the
network finds 7 characters, each position only competes among what it may be: the 1st, 2nd, 6th and 7th are
chosen among letters, the 3rd to 5th among digits. So look-alikes (an `A` and a `4`, an `O` and a `0`) cannot
swap places. A character the network sees as a `0` in a letter slot is simply an `O` (its confidence is then
how sure the network was of the shape, not of the exact letter; see `LOOKALIKES` in `js/core/utils.js`).
If the network is *sure* (80 %+) that a character is the wrong kind and nothing like the right kind (a clear
`7` where a letter belongs, e.g. `1AA6487`), it does not force a bad guess: the panel shows **"Not a valid
plate"** with what the photo really says. The same happens when the photo does not give 7 characters (a bad
crop, glare, a hidden character). In both cases the reservation form still fills the field (it may be a foreign plate) and then asks for the confirmation above.
Dragging a crop past the photo's edge is cut at the edge (`dragRect()` in `js/core/utils.js`, tested).

**Two-line plates** (`AB-` above `123-CD`) are read top row first, then left to right (`readingOrder()` in
`js/core/utils.js`, tested).

**Training.** The network trains in the browser on 14 fonts, with narrow and thin letters and photo-like
samples (blur, noise, uneven threshold), so narrow real-world plate characters (4 vs 6, A vs I) read better.
Characters also lean (shear) so slanted photos read better.

**Second looks.** When a character is read with under 60 % confidence, it is looked at again: the same glyph
a little bolder and a little thinner, with a different margin (6 looks), and the network's answers are averaged.
Sure characters are not re-checked, so the reader stays fast. When the photo is "not a valid plate", the
panel lists what each character really looks like instead of the forced guess.
Tests: `tests/plate-shape.test.js`. Characters read with under 60 %
confidence are highlighted and trigger gate rule R11 (a person must confirm). The count check is `plateIssue()`
in `js/core/utils.js` (tested).

## Using the keyboard, loading and disabled controls

The whole app can be used without a mouse (`tests/accessibility.test.js` pins the structure):

- **Tab / Shift+Tab** move through everything; the first Tab stop is a **Skip to the main content** button, and
  opening another screen moves focus into it. The current screen is marked in the navigation (`aria-current`).
- **Bays on every map** are focusable: Enter or Space presses them like a button.
- **Lists** (the styled drop-downs): Enter / Space / ↓ open, ↑ ↓ move, Enter chooses, Esc closes.
- **Dialogs** keep Tab inside, are named by their heading, close with Esc and give focus back to the control that
  opened them. Esc closes one layer at a time: dialog, then account menu, then the assistant.
- **Photo upload** buttons are real keyboard stops (Enter / Space opens the file chooser). The crop rectangle is
  mouse/touch only; without it the whole photo is read, so the keyboard path is complete.
- **Loading:** everything except two jobs is instant (data is local). Those two show a shimmering **skeleton**
  (it stands still for people who asked for reduced motion) and are announced to screen readers: reading a
  plate from a photo, and the neural network training in the AI lab.
- **Disabled controls say why** in a tooltip: the plate readers and the AI lab's *Test a character* / *Retrain*
  wait for the network, *Optimize allocation* needs two upcoming bookings, the clock's *back* steps stop at real
  time, and a booking that breaks a rule shows the reason above its disabled *Reserve* button.

## Time controls

- **Map at a time (everyone):** on the dashboard and the Parking spots screen. Shortcut chips (*Now, +1 h,
  +2 h, +4 h*) or a day (today … six days ahead) and a time. It never moves the clock; a banner says which time
  is shown, with a **Back to now** button.
- **Simulated time (admin only):** one panel on the Administration page, beside the traffic simulator, with −1 d / −1 h / −15′ / +15′ / +1 h / +1 d, a
  "jump to a date and time" field, and **Back to real time**. It moves the whole app (bookings are released as no-shows, stays run over, reminders are
  sent, prices follow the time of day) and a message says which of these just happened. Cars do not leave by
  themselves: the traffic simulator does that. The clock can go forward or back but **never before the real
  current moment**; going back undoes automatic no-shows.
- The simulated clock is **never saved**: every reload starts at real time, so nobody is left with a wrong
  time they cannot explain.

## Business rules

- **Tariff** (`js/core/tariff.js`; the prices are state, edited on the Tariffs screen): per hour 0.50 ₾
  (00–08), 3.00 ₾ (08–13), 2.00 ₾ (13–18), 1.00 ₾ (18–24). A stay is charged **minute by minute** (a stay across
  13:00 pays two rates), then multiplied by the role: student ×0.5, staff free, guest ×1, VIP ×1.5. The first
  **15 minutes** are free. Totals are rounded **up** to 10 tetri and billing stops after a week.
- **Gate decision** (`js/ai/knowledge.js`, 12 IF–THEN rules, forward chaining): unknown cars are guests; spot
  types are allowed by role and permit; a car with a booking gets its bay; walk-in **guests are turned away at
  90 % occupancy**; a walk-in may not take a bay booked to start within 3 h; low reader confidence needs a human
  (R11).
- **No-shows:** a booking whose driver has not arrived after a hold time (10–30 min, longer for a driver the
  model expects to be late, +15 min once if they say they are late) is released automatically and logged. Going
  back in simulated time undoes an automatic release (not one made by staff).
- **Today's conditions:** the weather and the exam-day switch are set by the administrator **for today only**
  (Conditions card on the dashboard). Other days are forecast as ordinary dry days, because nobody knows next
  week's weather. Both feed the forecast and the arrival probabilities.
- **Demo day:** `js/core/seed.js` generates today's parked cars, bookings and activity log from the same rules
  (no car arrives in the future); the traffic simulator adds arrivals and exits following a typical occupancy curve.

## The seven AI methods

All in `js/ai/`, all running for real in the page (explained, with demos, on the **AI lab** screen):

| # | Method | File | Used for |
|---|---|---|---|
| 1 | Search: A\* vs uniform-cost | `search.js` | routes from the entrance to a bay (and how many cells each looked at). Click any bay on the lab map to route to it. The drawn line comes from `driveline.js`: one straight lane, one turn of exactly the bay's angle (90° or 45°), and a dashed reverse curve into the parallel bays A1, A2, B1, B2 |
| 2 | Knowledge: IF–THEN rules, forward chaining | `knowledge.js` | gate decisions, allowed spot types, suggested bay |
| 3 | Uncertainty: Bayesian network | `uncertainty.js` | chance a driver is late / does not come, by weather, time of day, exam day and the driver's record (admin dashboard: Conditions card, risk table, next arrivals); how long to hold the bay |
| 4 | Optimization: simulated annealing | `optimization.js` | rearranging bookings so people walk less and nothing overlaps |
| 5 | Machine learning: k-NN, train/test split | `ml.js` | occupancy forecast for (weekday, hour, rain, **exam day**), "quietest time" |
| 6 | Neural network: MLP trained in the browser | `neural-net.js` | reading plate characters from a photo |
| 7 | NLP: Naive Bayes intents + entity extraction | `nlp.js` | the Georgian/English assistant (free spots, prices, forecast, booking, cancelling, finding a car, **talk to staff**, **I am late**) |

## Tests

```
npm test        # Node 18+, no dependencies (node --test tests/)
```

Tests come first: a rule or bug fix starts as a failing test in `tests/`.

| File | What it checks |
|---|---|
| `auth`, `admin-auth`, `sha256` | both sign-in flows, lockouts, sessions, password hashing |
| `access` | which screens and actions each role may use; which clicked controls are admin-only |
| `booking`, `schedule` | booking time rules, quarter-hour slots and durations, overlaps, one car one place, overstays, the map at a time, the clock |
| `operations` | booking end to end (a user cannot claim a role or need), entry/exit, no-shows, overstay moves |
| `tariff` | fees across bands, grace period, role multipliers, rounding |
| `driveline` | the drawn route: turns, final angle, parallel-bay reversing, clearance from other bays |
| `walkline` | walking to the building: side doors for staff and VIP, the +200 m walk round for everyone else, no walking through bays or the tower |
| `rules`, `models`, `lot`, `nlp` | the rule base, Bayesian network, forecast, route search, bay geometry, language understanding |
| `seed`, `utils` | the generated demo day obeys the same rules; loading damaged saves; shared helpers, plate format and `plateIssue` |
| `messages` | the message list (limits, unread, threads), reminders, ask to move, "I am late", release, extend, cancel only when booked, optimizer notices |
| `board` | the control-room classification: inside / ending / over / walk-in, expected / soon / late, no-shows |
| `conditions` | weather and exam day in the forecast and in the Bayesian network, today only |
| `i18n` | English and Georgian have the same keys, and every string the code asks for exists |
| `layout` | the HTML/CSS contract: header, floating assistant, dropdowns, responsive rules, forms |
| `accessibility` | keyboard use (skip link, file choosers, dialog focus, map as a group), skeletons, disabled controls with a reason, every gate function checks `allow('gate')`, no unused translation key |
| `structure` | every script is loaded, every file has a header comment, line length, no inline JS/CSS, no `eval` |

The app's files are plain `<script>` globals (no modules), so `tests/helpers/load-app.js` loads them into a Node
`vm` context with a controllable clock; the pure modules (`schedule`, `booking`, `access`, auth) also load with
`require`. Screens (`js/views/`, `js/ui/`) need a DOM and are checked by hand in a browser.

## Folder structure

```
index.html                 page markup for the screens plus the floating assistant (no inline CSS or JS)
css/
  tokens.css               CU colours (#336699, #162a4f, #ffa000), fonts, light/dark themes
  base.css                 reset, typography, form controls
  layout.css               navy header, account chip, side navigation, footer, responsive breakpoints
  components.css           buttons, cards, KPI tiles, tables, chips, dropdown, modal, toast
  map.css                  lot map (SVG bays, route, legend)
  views/                   one stylesheet per view (assistant.css = the floating button and panel)
js/
  auth/
    directory.js           seeder: users allowed to sign in + the fixed login code
    auth.js                student/staff sign-in: email check + one-time code (DOM-free, tested)
    admin-seed.js          seeder: administrators (salted password hashes only)
    admin-auth.js          administrator sign-in: username + password, short sessions (DOM-free, tested)
    kit.js                 shared by both: lockout, expiring sessions, storage that never throws
    sha256.js              SHA-256 + salted password hashing (checked against Node's crypto)
    access.js              which views and actions each role may use (the admin-only list lives here)
  i18n/translations.js     every interface string in English (en) and Georgian (ka)
  core/                    logic with no page code (testable in Node)
    booking.js             booking rules, time slots, durations, what a booking costs (pure, tested)
    schedule.js            overlaps, one-car rule, limit, overstay, extension and clock rules (pure, tested)
    messages.js            driver ↔ staff messages: limits, unread counts, threads (pure, tested)
    board.js               the control-room classification of cars and bookings (pure, tested)
    contact.js             reminders, ask to move, "I am late", release, extend, cancel (uses the app state)
    utils.js               DOM helpers, escaping, time formatting, translations, plate format and checks
    lot.js                 geometry of the 40 bays, drivable grid, walking distances
    driveline.js           the exact line a car draws to a bay (lanes, turns, reversing into parallel bays)
    walkline.js            the walk from a bay to the building: side doors (staff, VIP) or out the car entrance + 200 m (everyone else)
    state.js               app state, localStorage, activity log, bay status
    tariff.js              fee calculation across time-of-day bands
    operations.js          entry/exit, reserve(), no-show checks, traffic simulator
    seed.js                generates the demo day
  ai/                      the seven AI methods (table above)
  ui/
    helpers.js             view state, render helpers, day and time lists, toast, modal
    dropdown.js            every <select> becomes a button with its own list (disabled options greyed)
    chart.js               SVG line charts
    map.js                 draws the courtyard lot map
    render.js              theme, language, header, routing between views
  views/                   one file per screen; each owns its clicks and inputs (xxxClick(btn), bindXxx())
    dashboard, lot, reservations, messages, ops, gate, tariffs, ai-lab, admin   the screens
    assistant.js           the floating chat panel
    booking.js             the booking dialog
    timetravel.js          simulated clock panel and the map-at-a-time bar
    camera.js              photo, crop and plate reading (gate and reservation form)
    login.js               sign-in screens and the account chip
  app.js                   one click dispatcher that asks each screen in turn; keyboard; start-up (loaded last)
tests/                     npm test (see above); helpers/load-app.js loads the global scripts in Node
tools/hash-password.js     makes an admin seeder entry
CLAUDE.md                  the working rules for this project
TASKS.md                   what was built and fixed, round by round, with the test that proves each item
```

## How the scripts fit together

The files are classic `<script>` tags, not ES modules, so the app also runs straight from disk (`file://`).
They share one global scope and load in the order listed at the bottom of `index.html`:
translations → auth → core → AI → operations → UI → views → app. A file may only *call* functions from files
loaded before it while it is loading; inside functions that run later (clicks, rendering) any file can be used.

## Working on the code

The rules in `CLAUDE.md`, in short:

- **Tests first** (`tests/*.test.js`), then the feature; bugs start as a failing test.
- **Escape everything** that goes into HTML (`esc()`, or `textContent`; `t()` escapes its `{values}`).
- **Core code does not touch the page**; screens only read/write the DOM and call the logic modules.
- **Two languages:** every visible string is in both `en` and `ka` in `js/i18n/translations.js`; a test
  checks they match.
- **Admin-only** things (money, activity log, simulated clock, traffic simulation, weather/exam, reset) are
  gated in `js/auth/access.js`; a new admin control must be added to `ADMIN_CONTROLS` there.
- Each file starts with a header saying what it is for; comment *why*, not what.
- Keep this README, `TASKS.md` and the folder map current.

**To add a screen:** add `<section class="view" id="v-NAME">` and a nav link to `index.html`; a
`js/views/NAME.js` defining `RV.NAME = () => { ... }` (plus `nameClick(btn)` / `bindName()` if it has controls:
add them to `CLICK_HANDLERS` and `bind()` in `js/app.js`); a `css/views/NAME.css`; and list the screen in
`PUBLIC_VIEWS` or `ADMIN_VIEWS` in `js/auth/access.js` (a test fails until page, view function and access
list agree).

## Real versus simulated

**Real:** all parking logic, fees, booking rules, the seven AI modules, the neural network that is trained in
your browser and reads plates from uploaded photos, and the format check on what it reads.

**Simulated** (as the brief allows): the clock (admin time panel), the traffic generator, payment, the staff "call centre" (messages inside the page: no telephone, e-mail or SMS), weather and exam day (typed in by the administrator; no weather service), the camera
(replaced by photo upload), the 10-week occupancy history used to train the forecast, the one-time login code,
and storage (browser only). A real deployment needs a server and a database, where roles and bookings are
enforced on the server, not in the page.
