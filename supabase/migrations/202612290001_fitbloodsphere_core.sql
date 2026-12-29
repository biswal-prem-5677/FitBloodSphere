-- FitBloodSphere account-owned data model, schema version 1.
-- Apply only to a dedicated FitBloodSphere Supabase project, never to another app's database.

create or replace function public.fitbloodsphere_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.fitbloodsphere_set_updated_at() from public, anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  legacy_id text,
  name text not null check (length(btrim(name)) between 1 and 120),
  workout_date date not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 600),
  focus text not null default 'Strength'
    check (focus in ('Strength', 'Cardio', 'Mobility', 'Full body', 'Recovery')),
  status text not null default 'Completed'
    check (status in ('Planned', 'Completed', 'Skipped')),
  notes text not null default '',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint workout_sessions_id_user_id_key unique (id, user_id),
  constraint workout_sessions_user_legacy_id_key unique (user_id, legacy_id)
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid not null,
  position integer not null check (position > 0),
  name text not null check (length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default pg_catalog.now(),
  constraint workout_exercises_id_user_id_key unique (id, user_id),
  constraint workout_exercises_workout_owner_fkey
    foreign key (workout_id, user_id)
    references public.workout_sessions(id, user_id) on delete cascade,
  constraint workout_exercises_position_key unique (workout_id, user_id, position)
);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id uuid not null,
  position integer not null check (position > 0),
  reps integer not null check (reps >= 0),
  weight_kg numeric(9, 3) not null default 0 check (weight_kg >= 0),
  rpe numeric(3, 1) check (rpe is null or rpe between 1 and 10),
  created_at timestamptz not null default pg_catalog.now(),
  constraint workout_sets_exercise_owner_fkey
    foreign key (exercise_id, user_id)
    references public.workout_exercises(id, user_id) on delete cascade,
  constraint workout_sets_position_key unique (exercise_id, user_id, position)
);

create table if not exists public.nutrition_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  legacy_id text,
  name text not null check (length(btrim(name)) between 1 and 160),
  log_date date not null,
  meal_type text not null
    check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  calories_kcal numeric(10, 2) not null default 0 check (calories_kcal >= 0),
  protein_g numeric(10, 2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(10, 2) not null default 0 check (carbs_g >= 0),
  fat_g numeric(10, 2) not null default 0 check (fat_g >= 0),
  fiber_g numeric(10, 2) check (fiber_g is null or fiber_g >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint nutrition_entries_id_user_id_key unique (id, user_id),
  constraint nutrition_entries_user_legacy_id_key unique (user_id, legacy_id)
);

create table if not exists public.nutrition_entry_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id uuid not null,
  position integer not null check (position > 0),
  food_id text not null default 'custom',
  food_name text not null check (length(btrim(food_name)) between 1 and 160),
  grams numeric(10, 2) not null check (grams > 0 and grams <= 5000),
  nutrients_per_100g jsonb not null check (jsonb_typeof(nutrients_per_100g) = 'object'),
  source text not null default 'User-entered',
  source_record text not null default '',
  constraint nutrition_entry_ingredients_entry_owner_fkey
    foreign key (entry_id, user_id)
    references public.nutrition_entries(id, user_id) on delete cascade,
  constraint nutrition_entry_ingredients_position_key unique (entry_id, user_id, position)
);

create table if not exists public.saved_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  legacy_id text,
  name text not null check (length(btrim(name)) between 1 and 100),
  region text not null default 'My recipes',
  meal_type text not null check (meal_type in ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  category text not null default 'My recipes',
  description text not null default '',
  prep_time_label text not null default 'Not specified',
  method text not null default 'Personal recipe',
  default_servings integer not null default 1 check (default_servings between 1 and 20),
  estimate_notes text not null default '',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint saved_recipes_id_user_id_key unique (id, user_id),
  constraint saved_recipes_user_legacy_id_key unique (user_id, legacy_id)
);

create table if not exists public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null,
  position integer not null check (position > 0),
  food_id text not null default 'custom',
  food_name text not null check (length(btrim(food_name)) between 1 and 160),
  grams numeric(10, 2) not null check (grams > 0 and grams <= 5000),
  nutrients_per_100g jsonb not null check (jsonb_typeof(nutrients_per_100g) = 'object'),
  source text not null default 'User-entered',
  source_record text not null default '',
  constraint recipe_ingredients_recipe_owner_fkey
    foreign key (recipe_id, user_id)
    references public.saved_recipes(id, user_id) on delete cascade,
  constraint recipe_ingredients_position_key unique (recipe_id, user_id, position)
);

create table if not exists public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null,
  position integer not null check (position > 0),
  instruction text not null check (length(btrim(instruction)) between 1 and 500),
  constraint recipe_steps_recipe_owner_fkey
    foreign key (recipe_id, user_id)
    references public.saved_recipes(id, user_id) on delete cascade,
  constraint recipe_steps_position_key unique (recipe_id, user_id, position)
);

create table if not exists public.progress_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  legacy_id text,
  name text not null default 'Progress check-in',
  entry_date date not null,
  weight_kg numeric(7, 2) check (weight_kg is null or weight_kg > 0),
  body_fat_pct numeric(5, 2) check (body_fat_pct is null or body_fat_pct between 0 and 100),
  notes text not null default '',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint progress_entries_id_user_id_key unique (id, user_id),
  constraint progress_entries_user_legacy_id_key unique (user_id, legacy_id),
  constraint progress_entries_has_measurement check (weight_kg is not null or body_fat_pct is not null)
);

create index if not exists workout_sessions_user_date_idx
  on public.workout_sessions (user_id, workout_date desc);
create index if not exists workout_exercises_user_workout_idx
  on public.workout_exercises (user_id, workout_id, position);
create index if not exists workout_sets_user_exercise_idx
  on public.workout_sets (user_id, exercise_id, position);
create index if not exists nutrition_entries_user_date_idx
  on public.nutrition_entries (user_id, log_date desc);
create index if not exists nutrition_entry_ingredients_user_entry_idx
  on public.nutrition_entry_ingredients (user_id, entry_id, position);
create index if not exists saved_recipes_user_updated_idx
  on public.saved_recipes (user_id, updated_at desc);
create index if not exists recipe_ingredients_user_recipe_idx
  on public.recipe_ingredients (user_id, recipe_id, position);
create index if not exists recipe_steps_user_recipe_idx
  on public.recipe_steps (user_id, recipe_id, position);
create index if not exists progress_entries_user_date_idx
  on public.progress_entries (user_id, entry_date desc);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'workout_sessions',
    'workout_exercises',
    'workout_sets',
    'nutrition_entries',
    'nutrition_entry_ingredients',
    'saved_recipes',
    'recipe_ingredients',
    'recipe_steps',
    'progress_entries'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, public', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      table_name || '_select_own', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      table_name || '_insert_own', table_name);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      table_name || '_update_own', table_name);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      table_name || '_delete_own', table_name);
  end loop;
end;
$$;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, public;
grant select, insert, update on public.profiles to authenticated;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop trigger if exists workout_sessions_set_updated_at on public.workout_sessions;
create trigger workout_sessions_set_updated_at before update on public.workout_sessions
  for each row execute function public.fitbloodsphere_set_updated_at();
drop trigger if exists nutrition_entries_set_updated_at on public.nutrition_entries;
create trigger nutrition_entries_set_updated_at before update on public.nutrition_entries
  for each row execute function public.fitbloodsphere_set_updated_at();
drop trigger if exists saved_recipes_set_updated_at on public.saved_recipes;
create trigger saved_recipes_set_updated_at before update on public.saved_recipes
  for each row execute function public.fitbloodsphere_set_updated_at();
drop trigger if exists progress_entries_set_updated_at on public.progress_entries;
create trigger progress_entries_set_updated_at before update on public.progress_entries
  for each row execute function public.fitbloodsphere_set_updated_at();
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.fitbloodsphere_set_updated_at();
