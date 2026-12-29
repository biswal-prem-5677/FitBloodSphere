# FitBloodSphere

FitBloodSphere is a fitness tracking web app prototype for planning workouts, recording set-level training data, logging nutrition, and reviewing personal progress.

> **Project status:** early-stage prototype. The Apper-hosted version still uses mock data. A production database, durable user data, and full end-to-end security verification are not connected yet.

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
- Manual nutrition journal with editable macro values and quick-add presets for common Indian meals.
- Progress check-ins for body weight and body-fat entries, with a basic recorded-weight trend.

## Known limitations and roadmap

The following are not implemented or production-verified:

- Live database, durable persistence, and backend-enforced per-user row-level access.
- Normalized workout, exercise, and set tables; the current per-set data is stored as structured JSON in the existing workout log field.
- Background rest notifications, live session mode, saved reusable plans, and advanced progressive-overload recommendations.
- Verified food database, precise portion-aware nutrient lookup, complete Indian regional food coverage, barcode/photo/voice meal logging, and micronutrient tracking. Meal quick-add values are illustrative estimates and must be edited to match actual portions and recipes.
- AI coaching, adaptive programming, multilingual coaching, and wearable integrations.
- Production security review, accessibility review, automated tests, and production deployment checks.

## Visual identity

The primary visual system is **Amber Sunset**: deep cocoa brown (`#7C2D12`), burnt orange (`#EA580C`), amber (`#F59E0B`), golden yellow (`#FCD34D`), soft cream (`#FEF3C7`), and warm ivory (`#FFFDF4`). Warm light mode is the default, with a matching dark mode. Bright orange is used as an accent rather than as a background for small white text, preserving readable contrast.

## Technology

- React 19
- Vite
- React Router
- Tailwind CSS
- Apper SDK integration for the hosted app runtime and data layer

The hosted project relies on Apper platform configuration. This repository is a source snapshot; it is not a standalone production deployment.

## Local setup

1. Install Node.js (LTS).
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and configure the Apper project values for your own environment.
4. Start the development server:

   ```bash
   npm run dev
   ```

5. Create a production build:

   ```bash
   npm run build
   ```

Without valid Apper project configuration and an appropriate auth/data environment, the app may not authenticate or load hosted data locally.

## Data and security notes

- Do not commit `.env`, API keys, private credentials, or production user data.
- The checked-in JSON records are synthetic prototype data for development and preview use only.
- Mock policies are not a substitute for backend-enforced row-level security.
- Do not connect real user data or use the prototype for health, medical, or clinical decisions.
- Nutrition values are manually entered; quick-add preset values are illustrative estimates, not verified food-database values or dietary advice.
- Workout volume is estimated as reps × load for each set. Bodyweight and cardio entries logged at 0 kg are not comparable to loaded strength volume.

## Project roadmap

1. Connect a real database and establish verified authentication, ownership, and row-level security.
2. Normalize workout sessions, exercises, and sets into separate records once the backend schema is approved.
3. Improve progression analytics, personal records, and reusable routines.
4. Build a sourced, portion-aware nutrition catalogue with regional foods.
5. Add a carefully evaluated coaching layer and optional integrations.
6. Complete functional, security, accessibility, and deployment testing before launch.

## Automated checks

Run `npm test` for the training-progression calculation tests and `npm run build` for a production bundle. GitHub Actions runs both commands on pushes and pull requests to `main`.

## License

No open-source license has been added yet. Until a license is selected and all third-party notices and dependencies are reviewed, all rights are reserved by default.
