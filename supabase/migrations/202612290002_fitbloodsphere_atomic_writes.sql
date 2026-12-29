-- Atomic, authenticated writes for normalized workout and nutrition records.
-- Functions run as the calling authenticated role; RLS remains in force (SECURITY INVOKER).

create or replace function public.save_workout_session(
  p_id uuid,
  p_session jsonb,
  p_exercises jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workout_id uuid;
  v_exercise_id uuid;
  v_exercise jsonb;
  v_set jsonb;
  v_exercise_position integer := 0;
  v_set_position integer;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  if p_id is null then
    insert into public.workout_sessions (
      user_id, name, workout_date, duration_minutes, focus, status, notes
    ) values (
      v_user_id,
      p_session->>'name',
      (p_session->>'workout_date')::date,
      nullif(p_session->>'duration_minutes', '')::integer,
      coalesce(nullif(p_session->>'focus', ''), 'Strength'),
      coalesce(nullif(p_session->>'status', ''), 'Completed'),
      coalesce(p_session->>'notes', '')
    )
    returning id into v_workout_id;
  else
    update public.workout_sessions
      set name = p_session->>'name',
          workout_date = (p_session->>'workout_date')::date,
          duration_minutes = nullif(p_session->>'duration_minutes', '')::integer,
          focus = coalesce(nullif(p_session->>'focus', ''), 'Strength'),
          status = coalesce(nullif(p_session->>'status', ''), 'Completed'),
          notes = coalesce(p_session->>'notes', '')
      where id = p_id and user_id = v_user_id
      returning id into v_workout_id;
    if v_workout_id is null then
      raise exception 'Workout not found or not owned by this account.';
    end if;
    delete from public.workout_exercises
      where workout_id = v_workout_id and user_id = v_user_id;
  end if;

  for v_exercise in
    select value from jsonb_array_elements(coalesce(p_exercises, '[]'::jsonb))
  loop
    v_exercise_position := v_exercise_position + 1;
    insert into public.workout_exercises (user_id, workout_id, position, name)
      values (v_user_id, v_workout_id, v_exercise_position, v_exercise->>'name')
      returning id into v_exercise_id;

    v_set_position := 0;
    for v_set in
      select value from jsonb_array_elements(coalesce(v_exercise->'sets', '[]'::jsonb))
    loop
      v_set_position := v_set_position + 1;
      insert into public.workout_sets (
        user_id, exercise_id, position, reps, weight_kg, rpe
      ) values (
        v_user_id,
        v_exercise_id,
        v_set_position,
        (v_set->>'reps')::integer,
        coalesce(nullif(v_set->>'weight_kg', '')::numeric, 0),
        nullif(v_set->>'rpe', '')::numeric
      );
    end loop;
  end loop;

  return v_workout_id;
end;
$$;

revoke all on function public.save_workout_session(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_workout_session(uuid, jsonb, jsonb) to authenticated;

create or replace function public.save_nutrition_entry(
  p_id uuid,
  p_entry jsonb,
  p_ingredients jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_entry_id uuid;
  v_ingredient jsonb;
  v_position integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  if p_id is null then
    insert into public.nutrition_entries (
      user_id, name, log_date, meal_type, calories_kcal,
      protein_g, carbs_g, fat_g, fiber_g
    ) values (
      v_user_id,
      p_entry->>'name',
      (p_entry->>'log_date')::date,
      p_entry->>'meal_type',
      coalesce(nullif(p_entry->>'calories_kcal', '')::numeric, 0),
      coalesce(nullif(p_entry->>'protein_g', '')::numeric, 0),
      coalesce(nullif(p_entry->>'carbs_g', '')::numeric, 0),
      coalesce(nullif(p_entry->>'fat_g', '')::numeric, 0),
      nullif(p_entry->>'fiber_g', '')::numeric
    )
    returning id into v_entry_id;
  else
    update public.nutrition_entries
      set name = p_entry->>'name',
          log_date = (p_entry->>'log_date')::date,
          meal_type = p_entry->>'meal_type',
          calories_kcal = coalesce(nullif(p_entry->>'calories_kcal', '')::numeric, 0),
          protein_g = coalesce(nullif(p_entry->>'protein_g', '')::numeric, 0),
          carbs_g = coalesce(nullif(p_entry->>'carbs_g', '')::numeric, 0),
          fat_g = coalesce(nullif(p_entry->>'fat_g', '')::numeric, 0),
          fiber_g = nullif(p_entry->>'fiber_g', '')::numeric
      where id = p_id and user_id = v_user_id
      returning id into v_entry_id;
    if v_entry_id is null then
      raise exception 'Nutrition entry not found or not owned by this account.';
    end if;
    delete from public.nutrition_entry_ingredients
      where entry_id = v_entry_id and user_id = v_user_id;
  end if;

  for v_ingredient in
    select value from jsonb_array_elements(coalesce(p_ingredients, '[]'::jsonb))
  loop
    v_position := v_position + 1;
    insert into public.nutrition_entry_ingredients (
      user_id, entry_id, position, food_id, food_name, grams,
      nutrients_per_100g, source, source_record
    ) values (
      v_user_id,
      v_entry_id,
      v_position,
      coalesce(nullif(v_ingredient->>'food_id', ''), 'custom'),
      v_ingredient->>'food_name',
      (v_ingredient->>'grams')::numeric,
      coalesce(v_ingredient->'nutrients_per_100g', '{}'::jsonb),
      coalesce(nullif(v_ingredient->>'source', ''), 'User-entered'),
      coalesce(v_ingredient->>'source_record', '')
    );
  end loop;

  return v_entry_id;
end;
$$;

revoke all on function public.save_nutrition_entry(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_nutrition_entry(uuid, jsonb, jsonb) to authenticated;
