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

## Folder structure

```
index.html                 page markup for all seven views (no inline CSS or JS)
css/
  tokens.css               CU colours (#336699, #162a4f, #ffa000), fonts, light/dark themes
  base.css                 reset, typography, form controls
  layout.css               navy header, side navigation, footer, responsive breakpoints
  components.css           buttons, cards, KPI tiles, tables, status chips, date badges, modal, toast
  map.css                  lot map (SVG bays, route, legend)
  views/                   one stylesheet per view
js/
  i18n/translations.js     every interface string in English (en) and Georgian (ka)
  core/
    utils.js               DOM helpers, escaping, time formatting, translation lookup
    lot.js                 geometry of the 40 bays, drivable grid, walking distances
    state.js               app state, localStorage, activity log, bay status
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
  views/                   one file per screen: dashboard, lot, reservations, gate,
                           tariffs, assistant, ai-lab
  app.js                   event wiring and start-up (loaded last)
```

## How the scripts fit together

The files are classic `<script>` tags, not ES modules, so the app also runs when opened
straight from disk (`file://`). They share one global scope and must load in the order
listed at the bottom of `index.html`: translations → core → AI → operations → UI → views → app.
A file may only *call* functions from files loaded before it while it is loading;
inside functions that run later (clicks, rendering) any file can be used.

To add a view: add a `<section class="view" id="v-NAME">` to `index.html`, a link in the nav,
`js/views/NAME.js` defining `RV.NAME = () => { ... }`, `css/views/NAME.css`, and add `NAME`
to `VIEWS` in `js/ui/helpers.js`.

## Real versus simulated

Real: all parking logic, fees, the seven AI modules, plate reading from uploaded photos.
Simulated (as the brief allows): the clock (+15′ / +1h), the traffic generator, payment,
the camera (replaced by photo upload), the 10-week occupancy history used for training,
and storage (browser only — a real deployment needs a server database).
