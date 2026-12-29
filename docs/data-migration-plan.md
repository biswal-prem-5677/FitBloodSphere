# FitBloodSphere account-data migration plan

**Status (29 December 2026):** dedicated Supabase project and the core, workout/nutrition, saved-recipe and legacy account import migrations are deployed. Frontend Auth and cloud repositories cover workouts, nutrition, progress and personal recipes. The Data & Backups page supports versioned JSON export, strict preview validation and one-transaction restore. The RLS/import test script has passed in the connected project inside a rollback transaction. Real Auth and deployed-browser CRUD tests remain outstanding. No real legacy account export has been imported.

## 1. Provisioning gate — complete

- Created the dedicated Supabase project `fitbloodsphere` (ref `ikopvnlbelkflwmrbddj`) in the selected organization.
- Region: India (`ap-south-1`). Project status: `ACTIVE_HEALTHY`.
- Project creation quote: $0/month.
- Kept it separate from the existing `heartsync` project and its messaging/memory tables; that project was not modified.
- Project URL: `https://ikopvnlbelkflwmrbddj.supabase.co`.
- Configure Auth email verification, password reset, allowed redirect URLs and application origins.
- Store only the project URL and publishable key in the frontend environment. Never put database passwords, secret keys or service-role keys in browser variables.

## 2. Apply and verify schema — applied

Migrations `fitbloodsphere_core`, `fitbloodsphere_atomic_writes` and `saved_recipe_sync` were applied successfully on 29 December 2026. The project reports all ten tables with RLS enabled. Read-only privilege checks confirmed that `anon` has no SELECT or INSERT table privileges and that `authenticated` has SELECT grants. Supabase's security checks completed with no security findings; the only current notices are unused indexes on empty tables. The remaining checks are:
- all ten tables exist;
- RLS is enabled on all ten;
- authenticated CRUD policies exist for each user-owned table;
- profiles are self-only;
- child-to-parent composite foreign keys prevent cross-user references;
- anonymous access has no table grants.

Run/retain Supabase security/performance checks and add integration tests using two Auth users. These two-user negative tests have **not** been run yet. User A must never read or mutate User B's profiles, workouts, meal logs, recipes or progress entries. Include forged parent ids and mismatched `user_id` values in negative tests.

## 3. Prepare a read-only migration dry run

Use `prepareCloudMigration` in `src/lib/cloudDataMigration.js` to map exported data:
- `workouts_c` to `workout_sessions` + `workout_exercises` + `workout_sets`;
- legacy pipe-separated and current JSON `exerciseLog_c` formats to the same normalized sets;
- `nutrition_logs_c` to `nutrition_entries` + `nutrition_entry_ingredients`, retaining nutrient/source snapshots;
- `progress_entries_c` to `progress_entries`;
- `fitbloodsphere.saved-recipes.v1` browser records to `saved_recipes` + `recipe_ingredients` + `recipe_steps`.

The mapper deliberately does not copy the synthetic demo `Owner.Id` into cloud ownership. Rows are inserted under the authenticated account selected for the import; the database derives ownership from `auth.uid()`.

Review every conversion error and record count before any writes. The mapping functions are pure and do not make network/database calls.

## 4. Idempotent import and reconciliation

- Export and preserve a backup of each source before import.
- Use each source row's original `Id` as `legacy_id`; personal recipes use their local recipe id. The unique `(user_id, legacy_id)` constraints allow safe upserts and retries.
- Import parent records before children, preserving order by `position`.
- Run each parent and its children in a database transaction/RPC so a partial recipe or workout cannot be left behind.
- Reconcile source and destination counts, dates, nutrition totals, set counts, RPE values and ingredient provenance.
- Retain source exports until the owner accepts the reconciliation report.

## 5. Auth and core application cutover — code committed

The checked-in frontend now:
- initializes Supabase Auth with PKCE and persistent sessions;
- uses Supabase Auth for signup, login, logout, email OTP verification, password recovery and password updates;
- uses normalized workout, nutrition, progress and saved-recipe tables through `src/services/supabaseData.js`;
- calls transactional `save_workout_session`, `save_nutrition_entry` and `save_saved_recipe` RPC functions for parent/child writes;
- loads and saves personal recipes against the authenticated account so saved recipes are available across devices;
- provides an explicit browser-recipe import action that uses stable IDs, skips existing cloud IDs, reports content conflicts, verifies after import, and retains all local browser records;
- maps normalized records to the existing screen view models to preserve the current UI.

Still required before production:
- configure the Auth Site URL and allowlist the exact development/production redirect URLs;
- set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in each deployment environment;
- run signup, sign-in, sign-out, confirmation, password-reset and change-password tests with a dedicated test account;
- run two-user negative RLS tests, including forged parent ids and mismatched `user_id`;
- deploy the frontend and verify all CRUD flows in the real browser.

No old/demo data is dual-written or imported yet. Keep source exports intact until migration reconciliation passes.

## 6. Remaining data migration

- Each real user must first obtain an export from the trusted source that contains their existing records. No automatic read of the legacy SDK or synthetic demo JSON is attempted.
- Use Data & Backups to inspect the backup and import it into the currently signed-in account. The file's source account ID and any owner fields are informational only; database ownership is always derived from `auth.uid()`.
- Review inserted/skipped counts against source totals. Repeated imports are safe and do not overwrite already-present records.
- Resolve any validation errors in the source export and retry only after reviewing the changed backup.
- Keep checked-in synthetic demo records out of real user accounts. Keep the source backup until the user confirms reconciliation.

## 7. Security test and import verification

Run `supabase/tests/rls_and_import.sql` against the dedicated FitBloodSphere project. It creates two synthetic Auth users, verifies row visibility and forged-owner/cross-owner child rejection across all ten user-owned tables, tests import idempotency (including same-account source UUID detection), checks anonymous RPC execution is blocked, and rolls the entire transaction back. This test was run successfully against the connected project on 29 December 2026.

## 8. Launch gates

Before inviting the first users:
- two-user RLS isolation tests pass against the actual project;
- import is idempotent and has a tested restore path;
- account export and account deletion are implemented;
- daily backups/exports are monitored and restore-tested;
- auth emails and redirect URLs work on production domains;
- no credentials are committed and the deployed build is configured for the correct project;
- end-to-end tests run against a non-production project.

A free Supabase project may suit development or a low-traffic closed alpha, but it can pause after a week of inactivity and does not include automatic backups. Do not call the service production-ready solely because the schema or CI passes.
