# VitalPlate — Indian Eggetarian BP, Weight & Heart Rate Tracker

A single-file web app (`index.html`) for tracking zero-salt Indian eggetarian meals, blood pressure, morning weight and resting heart rate. Pure HTML, CSS and vanilla JavaScript: no build step and no dependencies.

## Features

- **Meal logger:** type a meal in plain language (for example `1/3 cup hung curd with grated small carrot, 2 egg whites and 1 whole egg, 1 tsp olive oil, zero salt`). It parses quantities (`1/3 cup`, `½`, `tsp`, `tbsp`, `g`, counts) and shows calories, protein, carbs, fat and sodium live, with a per-ingredient breakdown.
- **Multi-person tracking:** add family members under **People**. Each person has their own targets (including sodium ceiling), meals, vitals, saved meals and 7-day trends. Switch with the name picker in the header, copy a shared meal to another person in one click, and export everyone in one CSV with a Person column.
- **Accounts and cloud sync (optional):** sign up with a username, email and password; the email is verified by link before first sign-in, and passwords can be reset by email. Signed-in users' people, meals and vitals sync to their own private row in a SQLite database (Cloudflare D1), so the same data appears on every device. Passwords are hashed with PBKDF2-SHA256; the Claude API key never leaves the device. Without sign-in, the app works fully offline in the browser.
- **Zero added salt by default:** salt is counted only when you type it.
- **~110 Indian dishes and snacks** (dal tadka, idli, dosa, poha, paratha, rajma, chole, paneer dishes, egg bhurji, samosa, namkeen, chaat, sweets, chai…) with household portions (katori, plate, piece, handful). Home dishes count as zero added salt unless you type salt or "restaurant"; packaged and street snacks always include typical sodium and are flagged "salted".
- **DASH sodium guardrail:** editable ceiling (default 1,500 mg/day). It warns above 75% and alerts once the ceiling is exceeded.
- **Vitals:** weight, BP (Normal / Elevated / Stage 1 / Stage 2) and resting heart rate (Athletic / Optimal / Normal / High) badges.
- **Day cards** grouped by nine Indian meal slots, with a move-between-slots dropdown and remove with undo.
- **Reusable meal presets**, a **Meal ideas** tab, **7-day trends** charts and history, and **CSV export** (download or copy).
- **Optional Claude AI:** describes meal photos and refines macros. Inside claude.ai it is built in. In a normal browser, paste your own Anthropic API key under "Claude AI". The key is stored only in your browser and sent only to api.anthropic.com. Without a key, the offline parser does everything else.

## Run it

Open `index.html` in any modern browser. Data is saved in that browser's `localStorage`.

Nutrition values come from a built-in table (IFCT 2017 / USDA, unsalted, per 100 g). They are estimates for tracking and are not medical advice.

## Turning on accounts (one-time)

The server is a small Cloudflare Worker (`worker/worker.js`) with a D1 SQLite database (`worker/schema.sql`). Emails are sent through Brevo's free plan.

1. **Brevo:** sign up at brevo.com, add and verify your sender email under *Senders, domains & dedicated IPs*, then create an API key under *SMTP & API*.
2. **Worker:** in the Cloudflare dashboard, go to *Workers & Pages > Create > Worker*, name it `vitalplate-api`, deploy, then *Edit code*, paste `worker/worker.js` and deploy again.
3. **Settings > Bindings:** add a *D1 database* binding named `DB` pointing to `vitalplate-db`.
4. **Settings > Variables and secrets:** add `SITE_URL` = `https://sbatra65-blip.github.io/super-duper-guide/`, `ALLOWED_ORIGIN` = `https://sbatra65-blip.github.io`, `MAIL_FROM` = your verified Brevo sender, and a secret `BREVO_API_KEY`.
5. Put the Worker's address (e.g. `https://vitalplate-api.<you>.workers.dev`) into `API_BASE` in `index.html`.
