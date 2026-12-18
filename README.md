# CU Parking — prototype

A working prototype of the Caucasus University parking management web app (course project).
Plain HTML, CSS and JavaScript: no build step and no server needed.

## Run it

Open `index.html` in a browser. Everything also works from a simple local server:

```
python -m http.server 8000      # then open http://localhost:8000
```

Fonts load from Google Fonts. Demo data is saved in the browser's localStorage
("Reset demo data" in the sidebar starts a fresh day).

## Sign-in (prototype)

The app is locked until you sign in with a registered university email and a one-time code.

- **Seeded users:** `js/auth/directory.js` is the seeder: the students and staff who may sign in,
  the plate(s) of their own cars, plus the fixed login code. Add or remove people there.

  | Email | Name | Role | Own car |
  |---|---|---|---|
  | nino.beridze@cu.edu.ge | Nino Beridze | student | GG-104-ST |
  | levan.gelashvili@cu.edu.ge | Levan Gelashvili | student | DP-318-AA |
  | mariam.tsiklauri@cu.edu.ge | Mariam Tsiklauri | student | ZX-901-QA |
  | giorgi.kapanadze@cu.edu.ge | Giorgi Kapanadze | staff | LK-552-MM |
  | ana.lomidze@cu.edu.ge | Ana Lomidze | staff | EV-220-EC |

- **Code:** no email is actually sent. Every login code is **`1111`** (`SEED_CODE` in `directory.js`).
- An email that is not in the seeder is told it is not registered and gets no code step.
- The code expires after 5 minutes; "send again" waits 30 seconds; 5 wrong codes lock that email
  for 5 minutes (survives reloads).
- **Remember this device** (ticked by default) keeps you signed in for 30 days in the browser's
  `localStorage`; unticked, only until the browser closes. Sign out is in the header.
- Everything runs in the browser, so this demonstrates the flow but is not real security.

## Administrator sign-in

Administrators have their own login: on the sign-in screen choose **Administrator sign in**.

| Username | Password | Name |
|---|---|---|
| `admin` | `CuAdmin#2026` | System Administrator |

- Admins are seeded in `js/auth/admin-seed.js`, which stores only a salted hash, never the password.
  Add one with `node tools/hash-password.js <username> "<Full Name>" "<password>"` and paste the
  printed line into the list.
- Stricter than the student flow: no "remember me" (the session ends when the browser closes, and
  after 8 hours at most), 5 wrong passwords lock the username for 10 minutes, and a wrong username
  and a wrong password get the same message.
- **Header**: logo, clock, language (GEO/ENG), theme, and an account chip (initials and name) that opens a menu with
  the full name, e-mail, role and Sign out.
- **Assistant**: a round button at the bottom right of every screen opens the chat panel (full screen on phones;
  Esc closes it).
- **Admin-only screens** (rules in `js/auth/access.js`, checked before every action, not just hidden):
  - **Tariffs**: prices, time bands, role multipliers, grace period, fee calculator
  - **Administration**: revenue today, the activity log, **every car in the lot** (bay, plate, driver,
    since when, fee so far), weather/exam conditions, simulate traffic, the simulated clock, reset
  - **Entry / exit**: the gate console (read plates, register entries and exits, take payment)
  - **AI lab**: the internals of the seven AI methods
- **Admin-only inside shared screens:** the booking optimizer, the full bookings table (names, roles,
  AI predictions, check-in), the NLP debug panel, the role picker, and plates/fees in map tooltips
  and bay popups.
- **What a normal user sees:** the dashboard (free / reserved / occupied counts, forecast, their own
  next bookings), the map with each bay's status only, **their own bookings** (book, cancel), and the
  assistant. They can book only cars not registered to someone else, their booking role is fixed to
  their own (no picking VIP), and the assistant will only look up or cancel their own cars/bookings.
  Their own bay is outlined in yellow on the map. A user who types `#gate`, `#ai`, `#tariffs` or
  `#admin` in the address bar is sent back to the dashboard.
- Each person gets their own assistant chat history, so one person cannot read another's on a shared
  browser.
- As with student sign-in, everything runs in the browser, so this shows the design but is not
  real security: someone with developer tools can still edit the saved data. A real system enforces
  roles on a server.

## Booking a spot

Every way of booking ends in the same two-step dialog (`js/views/booking.js`), so nothing is booked
until you confirm:

1. **Review**: the spot, date and time, your car, and the **estimated price**, with one-click
   shortcuts to start *Now / in 30 min / 1 h / 2 h* and to stay *1-4 h*. "Not now" books nothing.
2. **Booked**: a "You are booked!" screen with the spot, time and price, a **Show route** button and
   a link to **My bookings** (where the new booking is highlighted).

Ways in, from fastest: the yellow **Reserve now** card on the dashboard and the bookings page (one
click, defaults to now, 2 h); a **free bay on the map** ("Reserve this spot", or the reason it cannot be
booked: taken, occupied, or reserved for other drivers); the **booking form** (any day and time);
and the **assistant** ("book a spot tomorrow at 10"), which now opens the same dialog.

- **Rules** (`js/core/booking.js`, tested): a booking cannot start before the current minute (no grace
  period), lasts 30 minutes to 12 hours, and starts within the next 7 days. The form's start time
  defaults to *now* and follows the clock until you type your own; errors show under the form.
- **Money:** nothing is charged when you book. The price shown is an estimate from the tariff (role
  discount and free minutes included); you pay when you leave for the time you actually park. "My
  bookings" has a price column (estimate for upcoming, amount paid for finished stays) and a
  "paid so far / upcoming" line.

### Choosing a spot, overlaps and time travel

- **Choose your own bay.** The dialog suggests the best free bay but also lists the other free ones as
  buttons and draws the lot **as it will be at the booking time**: click any highlighted bay to pick it.
  A "spot type" filter narrows the choice. Types you may not book stay visible but locked, with the reason:
  **VIP** is for VIP staff only, **Accessible** needs an accessibility permit on the car (in the seeded
  data: Levan's DP-318-AA), **EV** needs an electric car (Ana's EV-220-EC). Users cannot claim a need
  themselves; it comes from the car's record.
- **No overlaps** (`js/core/schedule.js`, tested): a bay cannot be booked within 30 minutes of another
  booking on it, **one car cannot hold two bookings at the same time**, a car that is parked inside cannot
  start a new booking, and a person has at most **5 active bookings**.
- **Overstaying.** If the previous driver's time is up and the car is still there, a booking starting
  within 15 minutes is **moved automatically** to the best other free bay and the user gets a notice
  (with an OK button). If no bay is free the booking is marked "waiting" and retried every tick. Admins see
  "N min over" on the cars list and "moved/blocked" in the activity log.
- **Show on map.** The bay button in "My bookings" (and "Show on map" after booking) opens the lot at
  the booking's time with the bay selected and routed. The lot page has a "map at time" bar to look at any
  later moment.
- **Time travel (admin only).** The header clock and the dashboard time bar open the same controls:
  −1 h / −15 min / +15 min / +1 h / +1 day, a date-time picker, and "back to real time". You can move
  forward or back but **never before the real current moment**. Going back undoes automatic no-shows.

## Tests

```
npm test        # Node 18+, no dependencies (node --test tests/)
```

Tests come first: a rule or bug fix starts as a failing test in `tests/`. What is covered:

| File | What it checks |
|---|---|
| `auth`, `admin-auth`, `sha256` | both sign-in flows, lockouts, sessions, password hashing |
| `access` | which screens and actions each role may use; which clicked controls are admin-only |
| `booking`, `schedule` | booking time rules, overlaps, one car one place, overstays, the map at a time, the clock |
| `operations` | booking end to end (including that a user cannot claim a role or need), entry/exit, no-shows, overstay moves |
| `tariff` | fees across bands, grace period, role multipliers, rounding |
| `rules`, `models`, `lot`, `nlp` | the rule base, Bayesian network, forecast, route search, language understanding |
| `seed`, `utils` | the generated demo day obeys the same rules; saving/loading; shared helpers |
| `i18n` | English and Georgian match, and every string the code asks for exists |
| `structure` | every script is loaded, every file has a header comment, line length, no inline JS/CSS, no `eval` |

Files in the app are plain `<script>` globals (no modules), so `tests/helpers/load-app.js` loads them into a
Node `vm` context with a controllable clock; the pure modules (`schedule`, `booking`, `access`, auth) also load
with `require`. Screens (`js/views/`, `js/ui/`) need a DOM and are checked by hand in the browser.

## Folder structure

```
index.html                 page markup for all seven screens plus the floating assistant (no inline CSS or JS)
css/
  tokens.css               CU colours (#336699, #162a4f, #ffa000), fonts, light/dark themes
  base.css                 reset, typography, form controls
  layout.css               navy header, side navigation, footer, responsive breakpoints
  components.css           buttons, cards, KPI tiles, tables, status chips, date badges, modal, toast
  map.css                  lot map (SVG bays, route, legend)
  views/                   one stylesheet per view
js/
  auth/
    directory.js           seeder: users allowed to sign in + the fixed login code
    auth.js                student/staff sign-in: email check + one-time code (DOM-free, tested)
    admin-seed.js          seeder: administrators (salted password hashes only)
    admin-auth.js          administrator sign-in: username + password, short sessions (DOM-free, tested)
    kit.js                 shared by both: lockout, expiring sessions, storage that never throws
    sha256.js              SHA-256 + salted password hashing (checked against Node's crypto)
    access.js              which views and actions each role may use (admin-only list lives here)
  i18n/translations.js     every interface string in English (en) and Georgian (ka)
  core/
    booking.js             booking rules (no past starts, limits) and what a booking costs / has cost (pure, tested)
    utils.js               DOM helpers, escaping, time formatting, translation lookup
    lot.js                 geometry of the 40 bays, drivable grid, walking distances
    state.js               app state, localStorage, activity log, bay status
    schedule.js            overlaps, one-car rule, limit, overstay and clock rules (pure, tested)
    tariff.js              fee calculation across time-of-day bands
    operations.js          entry/exit, bookings, no-show checks, traffic simulator
    seed.js                generates the demo day
  ai/                      the seven AI methods required by the brief
    search.js              1 Search — A* vs uniform-cost search (routes to bays)
    knowledge.js           2 Knowledge — IF–THEN rules + forward chaining (gate decisions)
    uncertainty.js         3 Uncertainty — Bayesian network (late arrival / no-show)
    optimization.js        4 Optimization — simulated annealing (booking → bay allocation)
    ml.js                  5 Machine learning — k-NN occupancy forecast, train/test split
    neural-net.js          6 Neural networks — MLP trained in the browser, plate reading
    nlp.js                 7 NLP — Naive Bayes intents + entity extraction (ka/en)
  ui/
    helpers.js             view state, render helpers, toast, modal
    chart.js               SVG line charts
    map.js                 draws the courtyard lot map
    render.js              theme, language, header clock, routing between views
  views/                   one file per screen (dashboard, lot, reservations, gate, tariffs, ai-lab, admin),
                           assistant (the floating chat panel), plus booking (the booking dialog), timetravel (clock and map-at-time),
                           camera (gate photo and crop), login. Each screen owns its clicks and inputs:
                           an xxxClick(btn) and a bindXxx() function
  app.js                   one click dispatcher that asks each screen in turn; keyboard; start-up (loaded last)
tests/                     npm test: see "Tests" above; tests/helpers/load-app.js loads the global scripts in Node
tools/                     hash-password.js: makes an admin seeder entry (node tools/hash-password.js ...)
TASKS.md                   the booking-integrity work: each rule and the test that proves it
```

## How the scripts fit together

The files are classic `<script>` tags, not ES modules, so the app also runs when opened
straight from disk (`file://`). They share one global scope and must load in the order
listed at the bottom of `index.html`: translations → core → AI → operations → UI → views → app.
A file may only *call* functions from files loaded before it while it is loading;
inside functions that run later (clicks, rendering) any file can be used.

To add a screen: add a `<section class="view" id="v-NAME">` to `index.html` and a nav link, a
`js/views/NAME.js` that defines `RV.NAME = () => { ... }` (plus `nameClick(btn)` and `bindName()` if it has
controls: add them to `CLICK_HANDLERS` and `bind()` in `js/app.js`), a `css/views/NAME.css`, and list the screen in
`PUBLIC_VIEWS` or `ADMIN_VIEWS` in `js/auth/access.js` (a test fails until the page, the view function and the access
list agree). Every control that does something admin-only must also be listed in `ADMIN_CONTROLS` in the same file.

## Rules of thumb used in the code

- **Money and admin-only actions are checked in code, twice**: the click dispatcher refuses an admin-only control
  for everyone else (`Access.adminActionFor`), and the functions themselves start with `allow('action')`.
- **Every booking path ends in `reserve()`** (`js/core/operations.js`), which re-validates time, car, person and bay,
  and fixes a user's role and special needs to what the directory and the car record say. The form and the chat
  assistant cannot grant more.
- **Core code does not touch the page.** `doEntry()` returns the route; the click handler decides to draw it.
- **Escape everything that goes into HTML** (`esc()`; `t()` escapes its `{values}`).
- **Two languages**: every string is in both `en` and `ka` (`js/i18n/translations.js`); a test checks it.

## Real versus simulated

Real: all parking logic, fees, the seven AI modules, plate reading from uploaded photos.
Simulated (as the brief allows): the clock (+15′ / +1h), the traffic generator, payment,
the camera (replaced by photo upload), the 10-week occupancy history used for training,
and storage (browser only — a real deployment needs a server database).
