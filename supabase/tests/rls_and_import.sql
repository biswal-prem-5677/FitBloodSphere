-- Run against the dedicated FitBloodSphere Supabase project.
-- This test creates two synthetic auth users and all their rows inside one transaction.
-- ROLLBACK at the end guarantees no test user or test data is retained.
begin;

insert into auth.users (
  id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at
) values
(
 '10000000-0000-4000-8000-000000000001','authenticated','authenticated',
 'fitbloodsphere-rls-a@example.invalid','',now(),
 '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()
),
(
 '10000000-0000-4000-8000-000000000002','authenticated','authenticated',
 'fitbloodsphere-rls-b@example.invalid','',now(),
 '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

insert into public.profiles(id,display_name) values
('10000000-0000-4000-8000-000000000001','RLS Test A');

insert into public.workout_sessions(id,user_id,legacy_id,name,workout_date)
values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','rls-a-workout','A workout',current_date);
insert into public.workout_exercises(id,user_id,workout_id,position,name)
values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',1,'Squat');
insert into public.workout_sets(user_id,exercise_id,position,reps,weight_kg)
values ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',1,8,40);

insert into public.nutrition_entries(id,user_id,legacy_id,name,log_date,meal_type)
values ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','rls-a-meal','A meal',current_date,'Lunch');
insert into public.nutrition_entry_ingredients(user_id,entry_id,position,food_name,grams,nutrients_per_100g)
values ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',1,'Rice',100,'{"calories":130}'::jsonb);

insert into public.progress_entries(id,user_id,legacy_id,entry_date,weight_kg)
values ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','rls-a-progress',current_date,70);

select public.save_saved_recipe(
 null,'rls-a-recipe',
 '{"name":"A recipe","meal_type":"Lunch","default_servings":1}'::jsonb,
 '[{"food_name":"Rice","grams":100,"nutrients_per_100g":{"calories":130}}]'::jsonb,
 '[{"instruction":"Cook"}]'::jsonb
);

-- Account B creates one record in each domain.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.profiles(id,display_name) values
('10000000-0000-4000-8000-000000000002','RLS Test B');
insert into public.workout_sessions(id,user_id,legacy_id,name,workout_date)
values ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','rls-b-workout','B workout',current_date);
insert into public.workout_exercises(id,user_id,workout_id,position,name)
values ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',1,'Deadlift');
insert into public.workout_sets(user_id,exercise_id,position,reps,weight_kg)
values ('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',1,5,80);
insert into public.nutrition_entries(id,user_id,legacy_id,name,log_date,meal_type)
values ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','rls-b-meal','B meal',current_date,'Lunch');
insert into public.nutrition_entry_ingredients(user_id,entry_id,position,food_name,grams,nutrients_per_100g)
values ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',1,'Oats',50,'{"calories":380}'::jsonb);
insert into public.progress_entries(id,user_id,legacy_id,entry_date,weight_kg)
values ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','rls-b-progress',current_date,80);
select public.save_saved_recipe(
 null,'rls-b-recipe',
 '{"name":"B recipe","meal_type":"Dinner","default_servings":1}'::jsonb,
 '[]'::jsonb,'[]'::jsonb
);

-- Back to account A. Import all four domains twice to prove retry idempotency.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_source_retry jsonb;
  v_existing_recipe_id uuid;
begin
  v_first := public.import_legacy_account_data(
    '[{"session":{"legacy_id":"import-workout-a","name":"Imported workout","workout_date":"2026-12-29","focus":"Strength","status":"Completed"},"exercises":[{"position":1,"name":"Bench press","sets":[{"position":1,"reps":8,"weight_kg":45,"rpe":8}]}]}]'::jsonb,
    '[{"entry":{"legacy_id":"import-meal-a","name":"Imported meal","log_date":"2026-12-29","meal_type":"Breakfast","calories_kcal":400,"protein_g":20,"carbs_g":50,"fat_g":10,"fiber_g":6},"ingredients":[{"position":1,"food_id":"rice","food_name":"Rice","grams":150,"nutrients_per_100g":{"calories":130},"source":"USDA","source_record":"NDB 20444"}]}]'::jsonb,
    '[{"legacy_id":"import-progress-a","name":"Imported check-in","entry_date":"2026-12-29","weight_kg":71.5}]'::jsonb,
    '[{"recipe":{"legacy_id":"import-recipe-a","name":"Imported recipe","region":"Home","meal_type":"Lunch","category":"My recipes","default_servings":2},"ingredients":[{"position":1,"food_id":"dal","food_name":"Cooked dal","grams":150,"nutrients_per_100g":{"calories":110},"source":"USDA","source_record":"NDB 16070"}],"steps":[{"position":1,"instruction":"Cook and serve."}]}]'::jsonb
  );

  v_second := public.import_legacy_account_data(
    '[{"session":{"legacy_id":"import-workout-a","name":"Imported workout","workout_date":"2026-12-29","focus":"Strength","status":"Completed"},"exercises":[{"position":1,"name":"Bench press","sets":[{"position":1,"reps":8,"weight_kg":45,"rpe":8}]}]}]'::jsonb,
    '[{"entry":{"legacy_id":"import-meal-a","name":"Imported meal","log_date":"2026-12-29","meal_type":"Breakfast","calories_kcal":400,"protein_g":20,"carbs_g":50,"fat_g":10,"fiber_g":6},"ingredients":[{"position":1,"food_id":"rice","food_name":"Rice","grams":150,"nutrients_per_100g":{"calories":130},"source":"USDA","source_record":"NDB 20444"}]}]'::jsonb,
    '[{"legacy_id":"import-progress-a","name":"Imported check-in","entry_date":"2026-12-29","weight_kg":71.5}]'::jsonb,
    '[{"recipe":{"legacy_id":"import-recipe-a","name":"Imported recipe","region":"Home","meal_type":"Lunch","category":"My recipes","default_servings":2},"ingredients":[{"position":1,"food_id":"dal","food_name":"Cooked dal","grams":150,"nutrients_per_100g":{"calories":110},"source":"USDA","source_record":"NDB 16070"}],"steps":[{"position":1,"instruction":"Cook and serve."}]}]'::jsonb
  );

  if (v_first->'workouts'->>'inserted')::integer <> 1
    or (v_first->'nutritionEntries'->>'inserted')::integer <> 1
    or (v_first->'progressEntries'->>'inserted')::integer <> 1
    or (v_first->'personalRecipes'->>'inserted')::integer <> 1 then
    raise exception 'First import did not insert one record per section: %', v_first;
  end if;

  if (v_second->'workouts'->>'skipped')::integer <> 1
    or (v_second->'nutritionEntries'->>'skipped')::integer <> 1
    or (v_second->'progressEntries'->>'skipped')::integer <> 1
    or (v_second->'personalRecipes'->>'skipped')::integer <> 1 then
    raise exception 'Second import was not idempotent: %', v_second;
  end if;

  -- Backups exported from this same account carry the database UUID as source_id.
  -- This detects rows created before legacy_id was populated and prevents self-duplicates.
  select id into v_existing_recipe_id from public.saved_recipes
    where user_id='10000000-0000-4000-8000-000000000001' and legacy_id='rls-a-recipe';

  v_source_retry := public.import_legacy_account_data(
    '[{"session":{"legacy_id":"another-copy-of-a-workout","source_id":"20000000-0000-4000-8000-000000000001","name":"A workout","workout_date":"2026-12-29","focus":"Strength","status":"Completed"}}]'::jsonb,
    '[{"entry":{"legacy_id":"another-copy-of-a-meal","source_id":"40000000-0000-4000-8000-000000000001","name":"A meal","log_date":"2026-12-29","meal_type":"Lunch","calories_kcal":0,"protein_g":0,"carbs_g":0,"fat_g":0}}]'::jsonb,
    '[{"legacy_id":"another-copy-of-progress","source_id":"50000000-0000-4000-8000-000000000001","name":"Progress check-in","entry_date":"2026-12-29","weight_kg":70}]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'recipe',jsonb_build_object(
        'legacy_id','another-copy-of-recipe',
        'source_id',v_existing_recipe_id,
        'name','A recipe','meal_type','Lunch','default_servings',1
      ),
      'ingredients','[]'::jsonb,
      'steps','[]'::jsonb
    ))
  );

  if (v_source_retry->'workouts'->>'skipped')::integer <> 1
    or (v_source_retry->'nutritionEntries'->>'skipped')::integer <> 1
    or (v_source_retry->'progressEntries'->>'skipped')::integer <> 1
    or (v_source_retry->'personalRecipes'->>'skipped')::integer <> 1 then
    raise exception 'Same-account backup import duplicated existing rows: %', v_source_retry;
  end if;
end $$;

-- Forged owner values and cross-owner child links must be rejected.
do $$
begin
  begin
    insert into public.workout_sessions(user_id,legacy_id,name,workout_date)
    values ('10000000-0000-4000-8000-000000000002','forged-owner','Forged owner',current_date);
    raise exception 'FAIL: forged user_id insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.workout_exercises(user_id,workout_id,position,name)
    values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',2,'Forged child');
    raise exception 'FAIL: cross-owner workout child unexpectedly succeeded';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.nutrition_entry_ingredients(user_id,entry_id,position,food_name,grams,nutrients_per_100g)
    values ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002',2,'Forged rice',50,'{}'::jsonb);
    raise exception 'FAIL: cross-owner nutrition child unexpectedly succeeded';
  exception when foreign_key_violation then null;
  end;
end $$;

do $$
declare
  v_rows integer;
begin
  select count(*) into v_rows from public.profiles;
  if v_rows <> 1 then raise exception 'Profile RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.workout_sessions;
  if v_rows <> 2 then raise exception 'Workout RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.workout_exercises;
  if v_rows <> 2 then raise exception 'Workout exercise RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.workout_sets;
  if v_rows <> 2 then raise exception 'Workout set RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.nutrition_entries;
  if v_rows <> 2 then raise exception 'Nutrition RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.nutrition_entry_ingredients;
  if v_rows <> 2 then raise exception 'Nutrition ingredient RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.progress_entries;
  if v_rows <> 2 then raise exception 'Progress RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.saved_recipes;
  if v_rows <> 2 then raise exception 'Recipe RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.recipe_ingredients;
  if v_rows <> 2 then raise exception 'Recipe ingredient RLS failed: % visible', v_rows; end if;
  select count(*) into v_rows from public.recipe_steps;
  if v_rows <> 2 then raise exception 'Recipe step RLS failed: % visible', v_rows; end if;

  update public.workout_sessions set name='A must not change B'
    where id='20000000-0000-4000-8000-000000000002';
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'Cross-user workout update unexpectedly changed % rows', v_rows; end if;

  delete from public.nutrition_entries
    where id='40000000-0000-4000-8000-000000000002';
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then raise exception 'Cross-user nutrition delete unexpectedly changed % rows', v_rows; end if;

  if has_function_privilege('anon','public.import_legacy_account_data(jsonb,jsonb,jsonb,jsonb)','execute') then
    raise exception 'Anonymous role unexpectedly can execute the import function.';
  end if;
  if not has_function_privilege('authenticated','public.import_legacy_account_data(jsonb,jsonb,jsonb,jsonb)','execute') then
    raise exception 'Authenticated role cannot execute the import function.';
  end if;
end $$;

select jsonb_build_object(
  'rls_tables_checked',10,
  'user_a_visible_rows',jsonb_build_object(
    'profiles',(select count(*) from public.profiles),
    'workout_sessions',(select count(*) from public.workout_sessions),
    'workout_exercises',(select count(*) from public.workout_exercises),
    'workout_sets',(select count(*) from public.workout_sets),
    'nutrition_entries',(select count(*) from public.nutrition_entries),
    'nutrition_entry_ingredients',(select count(*) from public.nutrition_entry_ingredients),
    'progress_entries',(select count(*) from public.progress_entries),
    'saved_recipes',(select count(*) from public.saved_recipes),
    'recipe_ingredients',(select count(*) from public.recipe_ingredients),
    'recipe_steps',(select count(*) from public.recipe_steps)
  ),
  'cross_user_update_rows',0,
  'cross_user_delete_rows',0,
  'import_retry','passed',
  'anonymous_import_execution','blocked'
) as test_results;

rollback;
