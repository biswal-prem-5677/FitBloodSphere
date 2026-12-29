# FitBloodSphere

FitBloodSphere is a fitness tracking web app prototype for planning workouts, recording set-level training data, logging nutrition, and reviewing personal progress.

> **Project status:** early-stage connected prototype. The frontend now uses Supabase Auth and the dedicated FitBloodSphere database for workouts, nutrition entries, progress check-ins and personal recipes. Existing browser recipes can be imported explicitly; original browser copies are retained. Real-account end-to-end tests, two-user isolation tests and migration of legacy workout/nutrition/progress data remain outstanding. The separate messaging/memory project `heartsync` was not modified.

## Current features

- Dashboard overview for recorded sessions, training time, nutrition entries, and recent measurements.
- Workout create, edit, delete, and history views.
- Full-body, upper-body, and lower-body workout starter templates.
- Exercise-by-exercise workout editor with **individual set rows** for reps, load (kg), and optional RPE (1–10).
- Backward-compatible reader for older pipe-separated workout logs, with new saves written as structured JSON in the existing workout log field.
- Workout summaries for exercise count, sets, reps, estimated load volume, and top load.
- Dedicated strength progression page with per-exercise load trends, completed-session history, cumulative volume, top-load records, and estimated 1RM comparisons.
- Chronological personal-record detection that compares a session only against earlier sessions, with unit-tested calculations.
- Adjustable rest timer on workout detail pages.
- Exercise reference library with 25 movements, muscle group, equipment, level, and technique cues.
- Nutrition journal with manual entries plus an ingredient-based meal builder, editable gram quantities, calculated energy/macros/fibre, and per-meal ingredient snapshots.
- Starter food catalogue with generic USDA FoodData Central reference values and per-item provenance.
- Recipes & Meal Prep page with seven editable regional-inspired recipe templates, ingredient substitutions/additions, serving scaling, preparation steps, and one-serving logging into the nutrition journal.
- Recipe calculations preserve the underlying ingredient source records and clearly separate one-serving estimates from scaled batch totals.
- Personal recipe workflow supports creating recipes from scratch, saving copies of starter recipes, editing, deleting and reusing account-synced recipes across devices.
- Recipe sync loads personal recipes from the authenticated Supabase account. A deliberate import action transfers missing browser recipes using stable legacy IDs, verifies the imported content, and keeps the original browser copy. Different local/cloud versions are reported as conflicts instead of being silently overwritten.
- Cooked-yield calculator accepts the measured final batch weight and a plated portion weight, then estimates nutrition per 100 g cooked and for the measured portion.
- Progress check-ins for body weight and body-fat entries, with a basic recorded-weight trend.
- Account Data & Backups page with versioned JSON export, import preview, validation, stable-ID deduplication, transactional import for all four personal-data domains, and post-import inserted/skipped reconciliation.

## Known limitations and roadmap

The following are not implemented or production-verified:

- Two-account integration tests, production Auth email/redirect configuration, deployment environment variables, and a complete security review. The browser app has not yet been deployed or tested with real user accounts.
- Migration of existing workout sessions, nutrition entries and progress check-ins from any prior data source. Personal recipes now have account-backed cloud storage and a verified, explicit browser-import workflow, but imports still require the user to initiate the operation.
- Background rest notifications, live session mode, saved reusable plans, and advanced progressive-overload recommendations.
- Comprehensive India-specific food coverage, validated recipe-specific nutrient-retention factors, a large verified branded food catalogue, barcode/photo/voice meal logging, and micronutrient tracking. Current regional-inspired recipes are editable templates built from a small generic USDA reference catalogue; they are not canonical recipes or a complete Indian food database.
- Browser recipe data is retained as a local recovery copy after import. Recipes with the same stable ID but different content are surfaced as conflicts; they are not automatically overwritten or merged.
- AI coaching, adaptive programming, multilingual coaching, and wearable integrations.
- Production security review, accessibility review, automated tests, and production deployment checks.

## Visual identity

The primary visual system is **Amber Sunset**: deep cocoa brown (`#7C2D12`), burnt orange (`#EA580C`), amber (`#F59E0B`), golden yellow (`#FCD34D`), soft cream (`#FEF3C7`), and warm ivory (`#FFFDF4`). Warm light mode is the default, with a matching dark mode. Bright orange is used as an accent rather than as a background for small white text, preserving readable contrast.

## Technology

- React 19
- Vite
- React Router
- Tailwind CSS
- Supabase Auth and Postgres with row-level security
- Supabase JavaScript client pinned at 2.121.0

The frontend uses the dedicated Supabase project for authentication and personal workout, nutrition and progress data. Configure the Supabase URL and publishable key in the deployment environment. No service-role or secret key belongs in browser code. This repository still needs a separate production deployment and live end-to-end account testing.

## Local setup

1. Install Node.js (LTS).
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for FitBloodSphere.
4. Start the development server:

   ```bash
   npm run dev
   ```

5. Create a production build:

   ```bash
   npm run build
   ```

Without the Supabase environment variables, the app shows a configuration error rather than silently falling back to demo data.

## Data and security notes

- Do not commit `.env`, API keys, private credentials, or production user data.
- The checked-in JSON records are synthetic prototype data for development and preview use only.
- Mock policies are not a substitute for backend-enforced row-level security.
- Do not connect real user data or use the prototype for health, medical, or clinical decisions.
- USDA FoodData Central reference nutrient values are public-domain CC0 data; the starter catalogue lists source records and uses per-100 g values. Generic reference samples are not guaranteed to match Indian varieties or recipes. The older Indian meal quick-add presets remain illustrative estimates.
- Ingredient-based meals and recipe servings store snapshots of food values, sources and gram quantities inside `ingredients_c` alongside calculated totals. This is a prototype storage shape; normalize into meal and meal-ingredient tables before production scale.
- Recipe batch scaling multiplies entered ingredient quantities and nutrient totals. The cooked-yield view divides ingredient-derived nutrients by the measured final cooked weight and assumes complete nutrient retention and even distribution. It does not model drained-liquid losses, cooking degradation, oil absorption or recipe-specific retention factors. Ingredients such as oil, ghee, sauces and seasonings must be added separately when used. Sodium and micronutrients are not currently calculated.
- Workout volume is estimated as reps × load for each set. Bodyweight and cardio entries logged at 0 kg are not comparable to loaded strength volume.

## Account data architecture

The core schema, atomic workout/nutrition write functions and atomic saved-recipe write function are in `supabase/migrations/202612290001_fitbloodsphere_core.sql`, `202612290002_fitbloodsphere_atomic_writes.sql` and `202612290003_saved_recipe_sync.sql`. They are deployed to the dedicated Supabase project `ikopvnlbelkflwmrbddj` in `ap-south-1`. See [data architecture](docs/data-architecture.md) and [the migration plan](docs/data-migration-plan.md). `src/services/supabaseData.js` maps workouts, nutrition, progress and saved recipes to normalized cloud tables. Checked-in demo records and browser recipes are not automatically copied into accounts. The separate `heartsync` project was not reused.

## Project roadmap

1. Run two-account RLS isolation tests, configure production authentication redirects and email delivery, and deploy the frontend with the Supabase environment variables.
2. Verify account export/import in a deployed browser with real users; then migrate legacy workout, nutrition and progress exports with reconciliation and rollback.
3. Improve progression analytics, personal records, and reusable routines.
4. Expand the recipe library using properly licensed India-specific food composition data and validated household recipe measurements.
5. Add a carefully evaluated coaching layer and optional integrations.
6. Complete functional, security, accessibility, and deployment testing before launch.

## Nutrition data provenance

The starter ingredient references are based on USDA FoodData Central SR Legacy and Foundation Foods records. USDA states that FoodData Central data are public domain and released under CC0 1.0; the app attributes FoodData Central and stores the relevant SR Legacy NDB record identifiers. This generic reference set is not a complete Indian food composition database and should not be treated as exact for local cultivars, cooking methods, brands or recipes. The seven recipe cards are editable meal-prep templates, not laboratory-analysed recipes.

Reference: [USDA FoodData Central API guide and data licensing](https://fdc.nal.usda.gov/api-guide/).

### Indian Food Composition Tables (IFCT 2017)

The official IFCT 2017 publication is an important Indian-specific reference, but its copyright notice says that reproduction for creating a product in an electronic format requires prior written permission from the National Institute of Nutrition. This repository does not copy IFCT tabular values. FitBloodSphere should obtain written permission before incorporating those data, or use appropriately licensed original analytical data.

Reference: [ICMR–NIN Indian Food Composition Tables 2017 (official publication)](https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf).

## Automated checks

Run `npm test` for training progression, nutrition calculations, recipe calculations, local recipe storage, cooked yield, cloud data mapping and backup validation; run `npm run build` for a production bundle. Run `supabase/tests/rls_and_import.sql` against the dedicated project in a transaction (it rolls back all synthetic test rows). GitHub Actions runs both commands on pushes and pull requests to `main`.

## License

No open-source license has been added yet. Until a license is selected and all third-party notices and dependencies are reviewed, all rights are reserved by default.
