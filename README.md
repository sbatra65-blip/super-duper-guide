# VitalPlate — Indian Eggetarian BP, Weight & Heart Rate Tracker

A single-file web app (`index.html`) for tracking zero-salt Indian eggetarian meals, blood pressure, morning weight and resting heart rate. Pure HTML, CSS and vanilla JavaScript: no build step and no dependencies.

## Features

- **Meal logger:** type a meal in plain language (for example `1/3 cup hung curd with grated small carrot, 2 egg whites and 1 whole egg, 1 tsp olive oil, zero salt`). It parses quantities (`1/3 cup`, `½`, `tsp`, `tbsp`, `g`, counts) and shows calories, protein, carbs, fat and sodium live, with a per-ingredient breakdown.
- **Multi-person tracking:** add family members under **People**. Each person has their own targets (including sodium ceiling), meals, vitals, saved meals and 7-day trends. Switch with the name picker in the header, copy a shared meal to another person in one click, and export everyone in one CSV with a Person column.
- **Accounts and cloud sync (optional):** sign up with a username, email and password; the email is verified before first sign-in, and passwords can be reset by email. Once signed in, all people, meals and vitals sync to the account so the same data appears on every device. Built on Supabase Auth; each account's data is private through row-level security (`supabase-setup.sql`). Without sign-in, the app works fully offline in the browser.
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

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase-setup.sql`.
3. In **Authentication > URL Configuration**, set **Site URL** to `https://sbatra65-blip.github.io/super-duper-guide/`.
4. Put the project URL and the publishable (anon) key into `SB_URL` and `SB_KEY` near the top of the accounts section in `index.html`. These are public values; row-level security keeps the data private.
