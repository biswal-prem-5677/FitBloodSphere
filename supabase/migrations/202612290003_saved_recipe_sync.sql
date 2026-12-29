-- Atomic personal-recipe saves with idempotent legacy imports.
-- SECURITY INVOKER ensures all writes remain subject to the caller's RLS policies.

create or replace function public.save_saved_recipe(
  p_id uuid,
  p_legacy_id text,
  p_recipe jsonb,
  p_ingredients jsonb,
  p_steps jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_recipe_id uuid;
  v_ingredient jsonb;
  v_step jsonb;
  v_position integer := 0;
  v_inserted boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  if jsonb_typeof(p_recipe) is distinct from 'object' then
    raise exception 'Recipe details must be a JSON object.';
  end if;
  if jsonb_typeof(coalesce(p_ingredients, '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Recipe ingredients must be a JSON array.';
  end if;
  if jsonb_typeof(coalesce(p_steps, '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Recipe steps must be a JSON array.';
  end if;

  if p_id is not null then
    update public.saved_recipes
      set legacy_id = coalesce(nullif(p_legacy_id, ''), legacy_id),
          name = p_recipe->>'name',
          region = coalesce(nullif(p_recipe->>'region', ''), 'My recipes'),
          meal_type = p_recipe->>'meal_type',
          category = coalesce(nullif(p_recipe->>'category', ''), 'My recipes'),
          description = coalesce(p_recipe->>'description', ''),
          prep_time_label = coalesce(nullif(p_recipe->>'prep_time_label', ''), 'Not specified'),
          method = coalesce(nullif(p_recipe->>'method', ''), 'Personal recipe'),
          default_servings = coalesce(nullif(p_recipe->>'default_servings', '')::integer, 1),
          estimate_notes = coalesce(p_recipe->>'estimate_notes', '')
      where id = p_id and user_id = v_user_id
      returning id into v_recipe_id;

    if v_recipe_id is null then
      raise exception 'Recipe not found or not owned by this account.';
    end if;

    delete from public.recipe_ingredients
      where recipe_id = v_recipe_id and user_id = v_user_id;
    delete from public.recipe_steps
      where recipe_id = v_recipe_id and user_id = v_user_id;
  else
    insert into public.saved_recipes (
      user_id, legacy_id, name, region, meal_type, category, description,
      prep_time_label, method, default_servings, estimate_notes
    ) values (
      v_user_id,
      nullif(p_legacy_id, ''),
      p_recipe->>'name',
      coalesce(nullif(p_recipe->>'region', ''), 'My recipes'),
      p_recipe->>'meal_type',
      coalesce(nullif(p_recipe->>'category', ''), 'My recipes'),
      coalesce(p_recipe->>'description', ''),
      coalesce(nullif(p_recipe->>'prep_time_label', ''), 'Not specified'),
      coalesce(nullif(p_recipe->>'method', ''), 'Personal recipe'),
      coalesce(nullif(p_recipe->>'default_servings', '')::integer, 1),
      coalesce(p_recipe->>'estimate_notes', '')
    )
    on conflict (user_id, legacy_id) do nothing
    returning id into v_recipe_id;

    if v_recipe_id is null then
      -- A previous import already created this legacy ID. Return it unchanged:
      -- an import retry must not overwrite an edited cloud recipe.
      select id into v_recipe_id
        from public.saved_recipes
        where user_id = v_user_id and legacy_id = p_legacy_id;

      if v_recipe_id is null then
        raise exception 'Recipe import conflicted but the existing owned recipe could not be found.';
      end if;

      return pg_catalog.jsonb_build_object('id', v_recipe_id, 'inserted', false);
    end if;

    v_inserted := true;
  end if;

  for v_ingredient in
    select value from jsonb_array_elements(coalesce(p_ingredients, '[]'::jsonb))
  loop
    v_position := v_position + 1;
    insert into public.recipe_ingredients (
      user_id, recipe_id, position, food_id, food_name, grams,
      nutrients_per_100g, source, source_record
    ) values (
      v_user_id,
      v_recipe_id,
      v_position,
      coalesce(nullif(v_ingredient->>'food_id', ''), 'custom'),
      v_ingredient->>'food_name',
      (v_ingredient->>'grams')::numeric,
      coalesce(v_ingredient->'nutrients_per_100g', '{}'::jsonb),
      coalesce(nullif(v_ingredient->>'source', ''), 'User-entered'),
      coalesce(v_ingredient->>'source_record', '')
    );
  end loop;

  v_position := 0;
  for v_step in
    select value from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb))
  loop
    v_position := v_position + 1;
    insert into public.recipe_steps (user_id, recipe_id, position, instruction)
    values (
      v_user_id,
      v_recipe_id,
      v_position,
      v_step->>'instruction'
    );
  end loop;

  return pg_catalog.jsonb_build_object('id', v_recipe_id, 'inserted', v_inserted);
end;
$$;

revoke all on function public.save_saved_recipe(uuid, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_saved_recipe(uuid, text, jsonb, jsonb, jsonb) to authenticated;
