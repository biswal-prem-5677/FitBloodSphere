# FitBloodSphere data architecture

**Status (29 December 2026):** dedicated FitBloodSphere Supabase project `ikopvnlbelkflwmrbddj` is provisioned in `ap-south-1`; migration `fitbloodsphere_core` is applied. All ten tables have RLS enabled. Anonymous SELECT/INSERT table privileges are absent, and the Supabase security check reported no security findings. Frontend auth/data integration and all user-data migration remain incomplete. This document records deployed schema state, not a claim that live app sync is active.

## Product decision

Cross-device persistence is a baseline capability in established products: MyFitnessPal syncs web and mobile changes through one account, and Hevy supports use of the same account across devices. FitBloodSphere should meet that baseline, then differentiate through trustworthy ingredient-level food estimates, measured cooked yield, and useful training/nutrition context.

## Current source-of-truth audit

- `src/services/supabaseClient.js` creates the Supabase browser client using the publishable key and PKCE session handling.
- `src/services/sdk.js` exposes the existing session/table interface backed by Supabase Auth and `src/services/supabaseData.js`.
- Workout sessions, exercises and sets are read/written through normalized tables; workout saves use the `save_workout_session` RPC.
- Nutrition diary entries and ingredient snapshots use normalized tables; meal saves use `save_nutrition_entry`.
- Progress check-ins use `progress_entries`.
- Personal recipes still use `fitbloodsphere.saved-recipes.v1` in browser local storage and have not been synced.
- Checked-in mock JSON still contains a synthetic `Owner`; it is not a real Supabase Auth identity and must never be copied into `user_id`.

## Target platform

Use the dedicated Supabase project for FitBloodSphere (Postgres + Supabase Auth + RLS), ref `ikopvnlbelkflwmrbddj`, region `ap-south-1`, URL `https://ikopvnlbelkflwmrbddj.supabase.co`. Its core migration has been applied and the project is healthy. Do not reuse the connected `heartsync` project: its schema contains messaging, memories and usage records for a different app.

The browser may use a Supabase publishable key with the user's Auth session. It must never contain a Supabase secret/service-role key. Every user-owned table has a `user_id` FK to `auth.users`, a default of `auth.uid()`, and database policies for each CRUD operation. Parent-child ownership is also enforced through composite foreign keys containing both the parent id and `user_id`.

## Schema map

| Table | Purpose |
| --- | --- |
| `profiles` | Minimal user profile and preferred timezone, keyed by Auth user id. |
| `workout_sessions` | Session date, duration, focus, status and notes. |
| `workout_exercises` | Ordered exercises within an owned session. |
| `workout_sets` | Ordered reps, load in kg and optional RPE per exercise. |
| `nutrition_entries` | Meal diary entry and calculated energy/macronutrient totals. |
| `nutrition_entry_ingredients` | Ingredient grams and immutable nutrient/source snapshots for that meal. |
| `saved_recipes` | Per-user personal recipe metadata and default servings. |
| `recipe_ingredients` | Ordered recipe ingredients and nutrient/source snapshots. |
| `recipe_steps` | Ordered preparation instructions. |
| `progress_entries` | Dated weight/body-fat check-ins and notes. |

The normalized workout tables replace the single JSON/text workout-log field in the prototype. Ingredient nutrient values remain snapshots on logged meals and saved recipes so an upstream food-catalogue update does not silently rewrite historical nutrition.

## Security rules

1. Enable RLS on every user-owned table.
2. Scope SELECT, INSERT, UPDATE and DELETE to authenticated users with `user_id = (select auth.uid())`; profiles use `id = (select auth.uid())`.
3. Use composite foreign keys so a child cannot reference another user's parent even if a client submits a forged parent id.
4. Let `user_id` default to `auth.uid()`; never trust a browser-supplied owner id.
5. Do not ship service-role/secret keys in Vite variables or client code.
6. Do not rely on frontend filters or the old Apper mock permissions for isolation.

## Runtime integration boundary

The core schema and `fitbloodsphere_atomic_writes` migrations in `supabase/migrations/` are deployed. The client and compatibility data layer are committed in `src/services/`. Pure data-conversion functions in `src/lib/cloudDataMigration.js` are unit-tested but are not yet connected to an import UI/job. Before treating cloud mode as production-ready, configure the Auth Site URL and redirect allowlist for the actual app origins, set the deployment environment variables, test signup/login/password recovery with real test users, and verify user-to-user data isolation against the deployed project. Then safely migrate any existing users' data and import browser recipes.

## Operations and cost constraints

Supabase's published Free plan currently lists 500 MB database storage, 50,000 monthly active users, 5 GB egress and 1 GB file storage, but free projects can pause after one week of inactivity and Free does not include automatic database backups. Treat that as a development/closed-alpha allowance, not a backup or uptime guarantee. Before real users rely on it, schedule tested exports/backups and define recovery objectives.

Reference links:
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase pricing](https://supabase.com/pricing)
- [MyFitnessPal account sync across web and app](https://support.myfitnesspal.com/hc/en-us/articles/360032623131-Using-your-MyFitnessPal-account-on-the-website)
- [Hevy switching devices/platforms](https://www.hevyapp.com/help/switch-devices-or-platforms/)
