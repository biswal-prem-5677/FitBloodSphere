# FitBloodSphere

FitBloodSphere is a fitness tracking web app prototype for planning workouts, recording exercise-level training data, logging nutrition, and reviewing progress.

> **Project status:** early-stage prototype. The current Apper-hosted version uses mock data. A production database, durable user data, and full end-to-end security verification are not yet connected.

## Current features

- Dashboard overview for recorded sessions, training time, nutrition entries, and recent measurements.
- Workout create, edit, delete, and history views.
- Workout starter templates for full-body, upper-body, and lower-body sessions.
- Exercise-level session log using `exercise | sets | reps | load in kg` rows.
- Workout detail summaries for total logged sets and estimated load volume.
- Adjustable rest timer on workout detail pages.
- Exercise reference library with 25 movements, muscle group, equipment, level, and technique cues.
- Manual nutrition journal for calories and macronutrients.
- Progress check-ins for body weight and body-fat entries, with a basic recorded-weight trend.

## Not implemented yet

The following are known roadmap items, not features to assume are present:

- Live database, durable persistence, and verified per-user row-level access.
- Individual set-by-set editing and history, PR detection, progressive-overload recommendations, and workout analytics.
- Rest timer during live workout entry, background notifications, and saved workout plans.
- Verified food database, portion-aware nutrition lookup, Indian regional food coverage, barcode/photo/voice meal logging, and micronutrient tracking.
- AI coaching, adaptive programming, multilingual coaching, and wearable integrations.
- Production security review, accessibility review, automated tests, and production deployment checks.

## Technology

- React 19
- Vite
- React Router
- Tailwind CSS
- Apper SDK integration for the hosted app runtime and data layer

The hosted project currently relies on Apper's platform SDK configuration. This repository is the source snapshot; it is not a standalone production deployment.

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
- Nutrition values are manually entered and should not be treated as verified nutrient estimates or dietary advice.
- Workout volume is a simple estimate calculated as sets × reps × load; bodyweight and cardio entries logged at 0 kg are not comparable to loaded strength volume.

## Project roadmap

1. Connect a real database and establish verified authentication, ownership, and row-level security.
2. Replace the text-based exercise log with structured exercise and set records.
3. Add workout progression analytics, personal records, and reusable routines.
4. Build a sourced, portion-aware nutrition catalogue with regional foods.
5. Add a carefully evaluated coaching layer and optional integrations.
6. Complete functional, security, accessibility, and deployment testing before launch.

## License

No open-source license has been added yet. Until a license is selected and all third-party notices and dependencies are reviewed, all rights are reserved by default.
