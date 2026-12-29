-- Idempotent account-owned import for exported legacy workout, nutrition and progress data.
-- Every write runs as the authenticated caller and remains subject to RLS.
-- Stable legacy IDs make retries safe. Existing cloud rows are never overwritten.
create or replace function public.import_legacy_account_data(
  p_workouts jsonb default '[]'::jsonb,
  p_nutrition_entries jsonb default '[]'::jsonb,
  p_progress_entries jsonb default '[]'::jsonb,
  p_personal_recipes jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_session jsonb;
  v_entry jsonb;
  v_progress jsonb;
  v_recipe jsonb;
  v_exercise jsonb;
  v_set jsonb;
  v_ingredient jsonb;
  v_step jsonb;
  v_parent_id uuid;
  v_child_id uuid;
  v_legacy_id text;
  v_source_id uuid;
  v_position integer;
  v_set_position integer;
  v_workouts_inserted integer := 0;
  v_workouts_skipped integer := 0;
  v_nutrition_inserted integer := 0;
  v_nutrition_skipped integer := 0;
  v_progress_inserted integer := 0;
  v_progress_skipped integer := 0;
  v_recipes_inserted integer := 0;
  v_recipes_skipped integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  if jsonb_typeof(p_workouts) is distinct from 'array'
    or jsonb_typeof(p_nutrition_entries) is distinct from 'array'
    or jsonb_typeof(p_progress_entries) is distinct from 'array'
    or jsonb_typeof(p_personal_recipes) is distinct from 'array' then
    raise exception 'Every import section must be a JSON array.';
  end if;

  if jsonb_array_length(p_workouts) > 500
    or jsonb_array_length(p_nutrition_entries) > 500
    or jsonb_array_length(p_progress_entries) > 500
    or jsonb_array_length(p_personal_recipes) > 500 then
    raise exception 'A backup may contain at most 500 records per section. Split larger backups into smaller exports.';
  end if;

  -- Workouts: parent, exercises and sets are inserted in this transaction.
  for v_item in select value from jsonb_array_elements(p_workouts)
  loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item->'session') is distinct from 'object' then
      raise exception 'Each workout must contain a session object.';
    end if;
    v_session := v_item->'session';
    v_legacy_id := nullif(btrim(v_session->>'legacy_id'), '');
    if v_legacy_id is null then
      raise exception 'Every workout requires a stable legacy_id.';
    end if;
    v_source_id := nullif(v_session->>'source_id','')::uuid;
    v_parent_id := null;
    if v_source_id is not null then
      select id into v_parent_id
        from public.workout_sessions
        where id = v_source_id and user_id = v_user_id;
      if v_parent_id is not null then
        v_workouts_skipped := v_workouts_skipped + 1;
        continue;
      end if;
    end if;
    if jsonb_typeof(coalesce(v_item->'exercises','[]'::jsonb)) is distinct from 'array'
      or jsonb_array_length(coalesce(v_item->'exercises','[]'::jsonb)) > 100 then
      raise exception 'Workout exercises must be an array with at most 100 items.';
    end if;

    insert into public.workout_sessions (
      user_id, legacy_id, name, workout_date, duration_minutes, focus, status, notes
    ) values (
      v_user_id,
      v_legacy_id,
      v_session->>'name',
      (v_session->>'workout_date')::date,
      nullif(v_session->>'duration_minutes','')::integer,
      coalesce(nullif(v_session->>'focus',''),'Strength'),
      coalesce(nullif(v_session->>'status',''),'Completed'),
      coalesce(v_session->>'notes','')
    )
    on conflict (user_id, legacy_id) do nothing
    returning id into v_parent_id;

    if v_parent_id is null then
      v_workouts_skipped := v_workouts_skipped + 1;
      continue;
    end if;
    v_workouts_inserted := v_workouts_inserted + 1;

    v_position := 0;
    for v_exercise in select value from jsonb_array_elements(coalesce(v_item->'exercises','[]'::jsonb))
    loop
      v_position := v_position + 1;
      if jsonb_typeof(v_exercise) is distinct from 'object'
        or jsonb_typeof(coalesce(v_exercise->'sets','[]'::jsonb)) is distinct from 'array'
        or jsonb_array_length(coalesce(v_exercise->'sets','[]'::jsonb)) > 100 then
        raise exception 'Each exercise must contain a sets array with at most 100 items.';
      end if;
      insert into public.workout_exercises(user_id,workout_id,position,name)
      values (v_user_id,v_parent_id,coalesce(nullif(v_exercise->>'position','')::integer,v_position),v_exercise->>'name')
      returning id into v_child_id;

      v_set_position := 0;
      for v_set in select value from jsonb_array_elements(coalesce(v_exercise->'sets','[]'::jsonb))
      loop
        v_set_position := v_set_position + 1;
        insert into public.workout_sets(user_id,exercise_id,position,reps,weight_kg,rpe)
        values (
          v_user_id,
          v_child_id,
          coalesce(nullif(v_set->>'position','')::integer,v_set_position),
          (v_set->>'reps')::integer,
          coalesce(nullif(v_set->>'weight_kg','')::numeric,0),
          nullif(v_set->>'rpe','')::numeric
        );
      end loop;
    end loop;
  end loop;

  -- Nutrition: preserve the recorded meal totals and ingredient value/source snapshots.
  for v_item in select value from jsonb_array_elements(p_nutrition_entries)
  loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item->'entry') is distinct from 'object'
      or jsonb_typeof(coalesce(v_item->'ingredients','[]'::jsonb)) is distinct from 'array'
      or jsonb_array_length(coalesce(v_item->'ingredients','[]'::jsonb)) > 200 then
      raise exception 'Each nutrition record must contain an entry object and up to 200 ingredient rows.';
    end if;
    v_entry := v_item->'entry';
    v_legacy_id := nullif(btrim(v_entry->>'legacy_id'), '');
    if v_legacy_id is null then
      raise exception 'Every nutrition entry requires a stable legacy_id.';
    end if;
    v_source_id := nullif(v_entry->>'source_id','')::uuid;
    v_parent_id := null;
    if v_source_id is not null then
      select id into v_parent_id
        from public.nutrition_entries
        where id = v_source_id and user_id = v_user_id;
      if v_parent_id is not null then
        v_nutrition_skipped := v_nutrition_skipped + 1;
        continue;
      end if;
    end if;

    insert into public.nutrition_entries (
      user_id,legacy_id,name,log_date,meal_type,calories_kcal,protein_g,carbs_g,fat_g,fiber_g
    ) values (
      v_user_id,
      v_legacy_id,
      v_entry->>'name',
      (v_entry->>'log_date')::date,
      v_entry->>'meal_type',
      coalesce(nullif(v_entry->>'calories_kcal','')::numeric,0),
      coalesce(nullif(v_entry->>'protein_g','')::numeric,0),
      coalesce(nullif(v_entry->>'carbs_g','')::numeric,0),
      coalesce(nullif(v_entry->>'fat_g','')::numeric,0),
      nullif(v_entry->>'fiber_g','')::numeric
    )
    on conflict (user_id,legacy_id) do nothing
    returning id into v_parent_id;

    if v_parent_id is null then
      v_nutrition_skipped := v_nutrition_skipped + 1;
      continue;
    end if;
    v_nutrition_inserted := v_nutrition_inserted + 1;

    v_position := 0;
    for v_ingredient in select value from jsonb_array_elements(coalesce(v_item->'ingredients','[]'::jsonb))
    loop
      v_position := v_position + 1;
      insert into public.nutrition_entry_ingredients (
        user_id,entry_id,position,food_id,food_name,grams,nutrients_per_100g,source,source_record
      ) values (
        v_user_id,
        v_parent_id,
        coalesce(nullif(v_ingredient->>'position','')::integer,v_position),
        coalesce(nullif(v_ingredient->>'food_id',''),'custom'),
        v_ingredient->>'food_name',
        (v_ingredient->>'grams')::numeric,
        coalesce(v_ingredient->'nutrients_per_100g','{}'::jsonb),
        coalesce(nullif(v_ingredient->>'source',''),'User-entered'),
        coalesce(v_ingredient->>'source_record','')
      );
    end loop;
  end loop;

  -- Progress check-ins.
  for v_progress in select value from jsonb_array_elements(p_progress_entries)
  loop
    if jsonb_typeof(v_progress) is distinct from 'object' then
      raise exception 'Each progress entry must be a JSON object.';
    end if;
    v_legacy_id := nullif(btrim(v_progress->>'legacy_id'),'');
    if v_legacy_id is null then
      raise exception 'Every progress entry requires a stable legacy_id.';
    end if;
    v_source_id := nullif(v_progress->>'source_id','')::uuid;
    v_parent_id := null;
    if v_source_id is not null then
      select id into v_parent_id
        from public.progress_entries
        where id = v_source_id and user_id = v_user_id;
      if v_parent_id is not null then
        v_progress_skipped := v_progress_skipped + 1;
        continue;
      end if;
    end if;

    insert into public.progress_entries (
      user_id,legacy_id,name,entry_date,weight_kg,body_fat_pct,notes
    ) values (
      v_user_id,
      v_legacy_id,
      coalesce(nullif(v_progress->>'name',''),'Progress check-in'),
      (v_progress->>'entry_date')::date,
      nullif(v_progress->>'weight_kg','')::numeric,
      nullif(v_progress->>'body_fat_pct','')::numeric,
      coalesce(v_progress->>'notes','')
    )
    on conflict (user_id,legacy_id) do nothing
    returning id into v_parent_id;

    if v_parent_id is null then v_progress_skipped := v_progress_skipped + 1;
    else v_progress_inserted := v_progress_inserted + 1;
    end if;
  end loop;

  -- Personal recipes: metadata, ingredient snapshots and steps are atomic.
  for v_item in select value from jsonb_array_elements(p_personal_recipes)
  loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item->'recipe') is distinct from 'object'
      or jsonb_typeof(coalesce(v_item->'ingredients','[]'::jsonb)) is distinct from 'array'
      or jsonb_typeof(coalesce(v_item->'steps','[]'::jsonb)) is distinct from 'array'
      or jsonb_array_length(coalesce(v_item->'ingredients','[]'::jsonb)) > 200
      or jsonb_array_length(coalesce(v_item->'steps','[]'::jsonb)) > 30 then
      raise exception 'Each recipe must contain recipe details, up to 200 ingredients and up to 30 steps.';
    end if;
    v_recipe := v_item->'recipe';
    v_legacy_id := nullif(btrim(v_recipe->>'legacy_id'),'');
    if v_legacy_id is null then
      raise exception 'Every personal recipe requires a stable legacy_id.';
    end if;
    v_source_id := nullif(v_recipe->>'source_id','')::uuid;
    v_parent_id := null;
    if v_source_id is not null then
      select id into v_parent_id
        from public.saved_recipes
        where id = v_source_id and user_id = v_user_id;
      if v_parent_id is not null then
        v_recipes_skipped := v_recipes_skipped + 1;
        continue;
      end if;
    end if;

    insert into public.saved_recipes (
      user_id,legacy_id,name,region,meal_type,category,description,
      prep_time_label,method,default_servings,estimate_notes
    ) values (
      v_user_id,
      v_legacy_id,
      v_recipe->>'name',
      coalesce(nullif(v_recipe->>'region',''),'My recipes'),
      v_recipe->>'meal_type',
      coalesce(nullif(v_recipe->>'category',''),'My recipes'),
      coalesce(v_recipe->>'description',''),
      coalesce(nullif(v_recipe->>'prep_time_label',''),'Not specified'),
      coalesce(nullif(v_recipe->>'method',''),'Personal recipe'),
      coalesce(nullif(v_recipe->>'default_servings','')::integer,1),
      coalesce(v_recipe->>'estimate_notes','')
    )
    on conflict (user_id,legacy_id) do nothing
    returning id into v_parent_id;

    if v_parent_id is null then
      v_recipes_skipped := v_recipes_skipped + 1;
      continue;
    end if;
    v_recipes_inserted := v_recipes_inserted + 1;

    v_position := 0;
    for v_ingredient in select value from jsonb_array_elements(coalesce(v_item->'ingredients','[]'::jsonb))
    loop
      v_position := v_position + 1;
      insert into public.recipe_ingredients (
        user_id,recipe_id,position,food_id,food_name,grams,nutrients_per_100g,source,source_record
      ) values (
        v_user_id,
        v_parent_id,
        coalesce(nullif(v_ingredient->>'position','')::integer,v_position),
        coalesce(nullif(v_ingredient->>'food_id',''),'custom'),
        v_ingredient->>'food_name',
        (v_ingredient->>'grams')::numeric,
        coalesce(v_ingredient->'nutrients_per_100g','{}'::jsonb),
        coalesce(nullif(v_ingredient->>'source',''),'User-entered'),
        coalesce(v_ingredient->>'source_record','')
      );
    end loop;

    v_position := 0;
    for v_step in select value from jsonb_array_elements(coalesce(v_item->'steps','[]'::jsonb))
    loop
      v_position := v_position + 1;
      insert into public.recipe_steps(user_id,recipe_id,position,instruction)
      values (
        v_user_id,
        v_parent_id,
        coalesce(nullif(v_step->>'position','')::integer,v_position),
        v_step->>'instruction'
      );
    end loop;
  end loop;

  return pg_catalog.jsonb_build_object(
    'workouts',pg_catalog.jsonb_build_object('inserted',v_workouts_inserted,'skipped',v_workouts_skipped),
    'nutritionEntries',pg_catalog.jsonb_build_object('inserted',v_nutrition_inserted,'skipped',v_nutrition_skipped),
    'progressEntries',pg_catalog.jsonb_build_object('inserted',v_progress_inserted,'skipped',v_progress_skipped),
    'personalRecipes',pg_catalog.jsonb_build_object('inserted',v_recipes_inserted,'skipped',v_recipes_skipped)
  );
end;
$$;

revoke all on function public.import_legacy_account_data(jsonb,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.import_legacy_account_data(jsonb,jsonb,jsonb,jsonb) to authenticated;
