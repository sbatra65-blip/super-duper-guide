# VitalPlate — Indian Eggetarian BP, Weight & Heart Rate Tracker

A single-file web app (`index.html`) for tracking zero-salt Indian eggetarian meals, blood pressure, morning weight and resting heart rate. Pure HTML, CSS and vanilla JavaScript: no build step and no dependencies.

## Features

- **Meal logger:** type a meal in plain language (for example `1/3 cup hung curd with grated small carrot, 2 egg whites and 1 whole egg, 1 tsp olive oil, zero salt`). It parses quantities (`1/3 cup`, `½`, `tsp`, `tbsp`, `g`, counts) and shows calories, protein, carbs, fat and sodium live, with a per-ingredient breakdown.
- **Multi-person tracking:** each user has their own targets (including sodium ceiling), meals, vitals, saved meals and 7-day trends, and can copy a shared meal to another user in one click. CSV export covers the signed-in user.
- **Username and password for each user:** first launch asks the main user to create a login; the main user can add family members and reset their passwords, and everyone can change their own. Each user sees only their own log. Passwords are stored only as salted PBKDF2-SHA256 hashes. This is a privacy lock for a shared device: data stays in that browser and is not encrypted.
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
