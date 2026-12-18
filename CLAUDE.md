# CU Parking: working rules

Plain HTML/CSS/JS prototype (no build step, no runtime dependencies). Node is used only for tests.
See `README.md` for features, the seeded sign-in users and the folder map.

## How to work on every task

1. **Tests first.** Before writing a feature, write tests for the rules and edge cases it must meet
   (`tests/*.test.js`, run with `npm test`). Watch them fail, then build until they pass. Fix bugs by
   adding a failing test first.
2. **Best practices.** Validate input, escape anything put into HTML (`esc()` / `textContent`), fail
   safely, keep secrets and magic numbers out of logic (named constants), and refactor existing code
   when a feature needs it.
3. **Clean, readable code.** Small functions with one job, descriptive names, no duplicated logic.
   Keep logic that has no DOM in its own module (injected clock and storage) so it can be tested in
   Node. Page code (`js/views/`) only reads/writes the DOM and calls the logic modules.
4. **Comment the why.** Each file starts with a short header saying what it is for; comment
   non-obvious decisions and rules, not what the next line obviously does.
5. **Visually scannable code.** Group related code under clear section banners, align repeated
   structures (tables of data, similar lines), and keep lines short enough to read without scrolling
   sideways in new code.
6. **Two languages.** Every user-visible string goes into both `en` and `ka` in
   `js/i18n/translations.js` (a test checks the keys match). Never hard-code UI text.
7. **Access control.** Anything about money (tariffs, revenue), the activity log, the simulated clock,
   traffic simulation, weather/exam conditions or data reset is admin-only. Gate it in code via
   `js/auth/access.js` (views and actions), not just by hiding buttons.
8. **Docs.** Keep `README.md` current: seeded users/passwords, folder map, how to run tests.

## Practical notes

- Everything runs in the browser; auth is a prototype flow, not real security. Say so where relevant.
- The shell safety check blocks renames/deletes, so prefer editing files in place and mention it
  to the user if a rename is wanted.
- Do not commit unless asked.
