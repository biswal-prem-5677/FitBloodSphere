# FitBloodSphere account-data migration plan

**Status:** conversion layer is implemented and unit-tested; no remote schema has been applied and no existing user data has been moved.

## 1. Provisioning gate

- Create a new Supabase project named for FitBloodSphere in the organization explicitly selected by the project owner.
- Keep it separate from the existing `heartsync` project and its messaging/memory tables.
- Use the India region (`ap-south-1`) unless there is a concrete data-residency or latency reason not to.
- Configure Auth email verification, password reset, allowed redirect URLs and application origins.
- Store only the project URL and publishable key in the frontend environment. Never put database passwords, secret keys or service-role keys in browser variables.

## 2. Apply and verify schema

Apply `supabase/migrations/202612290001_fitbloodsphere_core.sql` to the dedicated empty project. Then verify:
- all ten tables exist;
- RLS is enabled on all ten;
- authenticated CRUD policies exist for each user-owned table;
- profiles are self-only;
- child-to-parent composite foreign keys prevent cross-user references;
- anonymous access has no table grants.

Run Supabase security/performance checks and add integration tests using two Auth users. User A must never read or mutate User B's profiles, workouts, meal logs, recipes or progress entries. Include forged parent ids and mismatched `user_id` values in negative tests.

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

## 5. Auth and application cutover

Only after two-user RLS tests and the data import pass:
- replace the MemoryAdapter authentication with Supabase Auth;
- replace remaining SDK table calls with a typed data repository;
- make cloud records the single source of truth;
- migrate local recipes after sign-in and show a duplicate/merge choice when a matching cloud recipe already exists;
- remove demo user assumptions from runtime;
- test signup, login, logout, password reset, email verification, session expiry and account deletion.

Do not silently dual-write to the old SDK and Supabase. A controlled cutover is easier to reconcile and roll back.

## 6. Launch gates

Before inviting the first users:
- two-user RLS isolation tests pass against the actual project;
- import is idempotent and has a tested restore path;
- account export and account deletion are implemented;
- daily backups/exports are monitored and restore-tested;
- auth emails and redirect URLs work on production domains;
- no credentials are committed and the deployed build is configured for the correct project;
- end-to-end tests run against a non-production project.

A free Supabase project may suit development or a low-traffic closed alpha, but it can pause after a week of inactivity and does not include automatic backups. Do not call the service production-ready solely because the schema or CI passes.
