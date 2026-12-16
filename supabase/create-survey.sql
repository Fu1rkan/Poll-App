-- Run after schema.sql. p_survey has the shape of CreateSurveyInput.
begin;

create or replace function public.create_survey(p_survey jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  -- Match the whitespace removed by JavaScript String.trim().
  whitespace constant text := E' \t\n\r\f\013\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005'
    || E'\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
  timestamp_pattern constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}'
    || '([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$';
  new_survey_id uuid;
  survey_title text;
  survey_category text;
  survey_end timestamptz;
  question jsonb;
  question_number integer;
  prompt text;
  answer_count integer;
  unique_answers integer;
  answer_options jsonb;
begin
  survey_title := pg_catalog.btrim(p_survey ->> 'title', whitespace);
  if pg_catalog.jsonb_typeof(p_survey -> 'title') is distinct from 'string' or survey_title = '' then
    raise exception 'Enter a survey name.' using errcode = '22023';
  end if;

  survey_category := p_survey ->> 'category';
  if survey_category is null or survey_category not in (
    'Team Activities',
    'Health & Wellness',
    'Gaming & Entertainment',
    'Education & Learning',
    'Lifestyle & Preferences',
    'Technology & Innovation'
  ) then
    raise exception 'Choose a valid category.' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_typeof(p_survey -> 'description') not in ('string', 'null') then
    raise exception 'The description must be text.' using errcode = '22023';
  end if;

  if p_survey ->> 'endDate' is not null then
    if (p_survey ->> 'endDate') !~ timestamp_pattern then
      raise exception 'Enter a valid timestamp with a time zone.' using errcode = '22023';
    end if;
    survey_end := (p_survey ->> 'endDate')::timestamptz;
    if survey_end <= pg_catalog.clock_timestamp() then
      raise exception 'The end date must be in the future.' using errcode = '22023';
    end if;
  end if;

  if pg_catalog.jsonb_typeof(p_survey -> 'questions') is distinct from 'array'
     or p_survey -> 'questions' = '[]'::jsonb then
    raise exception 'Add at least one question.' using errcode = '22023';
  end if;

  insert into public.surveys (title, description, category, end_date)
  values (
    survey_title,
    nullif(pg_catalog.btrim(p_survey ->> 'description', whitespace), ''),
    survey_category,
    survey_end
  )
  returning id into new_survey_id;

  for question, question_number in
    select q.value, q.ordinality
    from pg_catalog.jsonb_array_elements(p_survey -> 'questions') with ordinality as q
  loop
    prompt := pg_catalog.btrim(question ->> 'questionText', whitespace);
    if pg_catalog.jsonb_typeof(question -> 'questionText') is distinct from 'string' or prompt = '' then
      raise exception 'Enter text for question %.', question_number using errcode = '22023';
    end if;

    if question ? 'allowMultiple'
       and pg_catalog.jsonb_typeof(question -> 'allowMultiple') <> 'boolean' then
      raise exception 'Invalid selection mode for question %.', question_number using errcode = '22023';
    end if;

    if pg_catalog.jsonb_typeof(question -> 'options') is distinct from 'array' then
      raise exception 'Missing answers for question %.', question_number using errcode = '22023';
    end if;
    answer_count := pg_catalog.jsonb_array_length(question -> 'options');
    if answer_count not between 2 and 6 then
      raise exception 'Provide 2 to 6 answers for question %.', question_number using errcode = '22023';
    end if;

    -- Every submitted option must contribute a distinct, non-empty text.
    select
      pg_catalog.count(distinct pg_catalog.lower(a.answer)),
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', pg_catalog.gen_random_uuid(), 'text', a.answer, 'votes', 0)
        order by a.ordinality
      )
    into unique_answers, answer_options
    from (
      select pg_catalog.btrim(o.value #>> '{}', whitespace) as answer, o.ordinality
      from pg_catalog.jsonb_array_elements(question -> 'options') with ordinality as o
      where pg_catalog.jsonb_typeof(o.value) = 'string'
    ) as a
    where a.answer <> '';

    if unique_answers <> answer_count then
      raise exception 'Answers to question % must be unique, non-empty text.', question_number
        using errcode = '22023';
    end if;

    insert into public.questions (
      survey_id, question_text, options, allow_multiple, position, submission_count
    ) values (
      new_survey_id,
      prompt,
      answer_options,
      coalesce((question ->> 'allowMultiple')::boolean, false),
      question_number - 1,
      0
    );
  end loop;

  return new_survey_id;
end;
$function$;

revoke all on function public.create_survey(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.create_survey(jsonb) to anon;

commit;

-- Expected for both tables: RLS and anon_execute true, all other flags false.
select
  t.relname as table_name,
  t.relrowsecurity as rls_enabled,
  pg_catalog.has_function_privilege('anon', 'public.create_survey(jsonb)', 'EXECUTE') as anon_execute,
  pg_catalog.has_function_privilege('authenticated', 'public.create_survey(jsonb)', 'EXECUTE')
    as authenticated_execute,
  pg_catalog.has_function_privilege('service_role', 'public.create_survey(jsonb)', 'EXECUTE')
    as service_role_execute,
  pg_catalog.has_table_privilege('anon', t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE') as anon_direct_write
from pg_catalog.pg_class as t
where t.oid in ('public.surveys'::regclass, 'public.questions'::regclass);

-- Optional tests. Select and run the entire block from BEGIN through ROLLBACK.
/*
begin;
set local role anon;

do $tests$
declare
  sample constant jsonb := '{
    "title": " Team lunch ",
    "category": "Team Activities",
    "id": "00000000-0000-0000-0000-000000000000",
    "createdAt": "2000-01-01T00:00:00Z",
    "questions": [
      {"questionText": " Which day? ", "options": [" Monday ", "Friday"], "submissionCount": 99},
      {"questionText": "Which dishes?", "options": ["Pasta", "Salad"], "allowMultiple": true, "position": 9}
    ]
  }';
  created_id uuid;
  rejected_title constant text := 'Rejected survey ' || pg_catalog.gen_random_uuid()::text;
  invalid_patch jsonb;
begin
  created_id := public.create_survey(sample);
  if not exists (
    select 1
    from public.surveys as s
    join public.questions as a on a.survey_id = s.id and a.position = 0
    join public.questions as b on b.survey_id = s.id and b.position = 1
    where s.id = created_id and s.id <> (sample ->> 'id')::uuid
      and s.title = 'Team lunch' and s.description is null and s.end_date is null
      and s.created_at = pg_catalog.now() and a.question_text = 'Which day?'
      and not a.allow_multiple and b.allow_multiple
      and a.submission_count = 0 and b.submission_count = 0
      and a.options #>> '{0,text}' = 'Monday' and a.options #>> '{1,text}' = 'Friday'
      and a.options #>> '{0,votes}' = '0' and b.options #>> '{1,votes}' = '0'
      and a.options #>> '{0,id}' <> a.options #>> '{1,id}'
  ) then
    raise exception 'Incorrect survey, questions or answer options.';
  end if;

  created_id := public.create_survey(sample || pg_catalog.jsonb_build_object(
    'description', ' Pick a day. ', 'endDate', pg_catalog.now() + interval '1 day'
  ));
  if not exists (
    select 1 from public.surveys as s
    where s.id = created_id and s.description = 'Pick a day.'
      and s.end_date = pg_catalog.now() + interval '1 day'
  ) then
    raise exception 'Incorrect optional fields.';
  end if;

  for invalid_patch in
    select p.value from pg_catalog.jsonb_array_elements('[
      {"title":"   "},
      {"category":"All Surveys"},
      {"description":42},
      {"endDate":"2000-01-01T00:00:00Z"},
      {"endDate":"2099-02-30T00:00:00Z"},
      {"endDate":"infinity"},
      {"questions":[]},
      {"questions":null},
      {"questions":[{"questionText":"  ","options":["Yes","No"]}]},
      {"questions":[{"questionText":"Join?","options":["Yes"]}]},
      {"questions":[{"questionText":"Pick?","options":["A","B","C","D","E","F","G"]}]},
      {"questions":[{"questionText":"Join?","options":["Yes","  "]}]},
      {"questions":[{"questionText":"Join?","options":["Yes",{"id":"x","text":"No","votes":99}]}]},
      {"questions":[{"questionText":"Join?","options":["Yes","No"],"allowMultiple":"false"}]},
      {"questions":[{"questionText":"Join?","options":["Yes","No"],"allowMultiple":null}]},
      {"questions":[{"questionText":"Join?","options":["Yes","No"]},
                    {"questionText":"When?","options":["Friday"," FRIDAY "]}]}
    ]'::jsonb) as p
  loop
    begin
      perform public.create_survey(
        sample || pg_catalog.jsonb_build_object('title', rejected_title) || invalid_patch
      );
      raise exception 'Unexpectedly accepted input: %', invalid_patch;
    exception when invalid_parameter_value or datetime_field_overflow then
      null;
    end;
  end loop;

  if exists (select 1 from public.surveys where title = rejected_title) then
    raise exception 'A rejected survey was partially saved.';
  end if;
end;
$tests$;

set constraints all immediate;
rollback;
*/
