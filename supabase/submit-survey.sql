-- Run after schema.sql. p_submission follows SurveySubmission.
begin;

create or replace function public.submit_survey(p_submission jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_id uuid;
  deadline timestamptz;
  answers jsonb := p_submission -> 'answers';
  selections jsonb;
  question_count integer;
  question record;
  selected jsonb;
  selection_count integer;
  matched_count integer;
  updated_options jsonb;
begin
  if pg_catalog.jsonb_typeof(p_submission -> 'surveyId') is distinct from 'string'
     or (p_submission ->> 'surveyId') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Invalid survey ID.' using errcode = '22023';
  end if;
  target_id := (p_submission ->> 'surveyId')::uuid;

  if pg_catalog.jsonb_typeof(answers) is distinct from 'array'
     or answers = '[]'::jsonb
     or p_submission - 'surveyId' - 'answers' <> '{}'::jsonb then
    raise exception 'Expected a survey ID and a non-empty answers array.' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_catalog.jsonb_array_elements(answers) as a(item)
    where pg_catalog.jsonb_typeof(item -> 'questionId') is distinct from 'string'
       or pg_catalog.jsonb_typeof(item -> 'selectedOptionIds') is distinct from 'array'
       or item - 'questionId' - 'selectedOptionIds' <> '{}'::jsonb
  ) then
    raise exception 'Each answer requires a question ID and an option ID array.' using errcode = '22023';
  end if;

  -- Index by question ID so the client can send answers in any order.
  select pg_catalog.jsonb_object_agg(pg_catalog.lower(item ->> 'questionId'), item -> 'selectedOptionIds'),
         pg_catalog.count(distinct pg_catalog.lower(item ->> 'questionId'))
  into selections, question_count
  from pg_catalog.jsonb_array_elements(answers) as a(item);

  if question_count <> pg_catalog.jsonb_array_length(answers) then
    raise exception 'Duplicate question ID.' using errcode = '22023';
  end if;

  -- Serialize submissions per survey and lock its questions in a stable order.
  select s.end_date into deadline
  from public.surveys as s where s.id = target_id for update;
  if not found then
    raise exception 'Survey not found.' using errcode = 'PS002';
  end if;

  perform q.id from public.questions as q
  where q.survey_id = target_id order by q.position for update;
  get diagnostics question_count = row_count;

  -- A survey may have ended while this transaction waited for a lock.
  if deadline <= pg_catalog.clock_timestamp() then
    raise exception 'This survey has ended.' using errcode = 'PS001';
  end if;
  if question_count <> pg_catalog.jsonb_array_length(answers) then
    raise exception 'Answer every question exactly once.' using errcode = '22023';
  end if;

  for question in
    select q.id, q.allow_multiple, q.options
    from public.questions as q where q.survey_id = target_id order by q.position
  loop
    selected := selections -> question.id::text;
    if selected is null then
      raise exception 'Missing answer for question %.', question.id using errcode = '22023';
    end if;
    selection_count := pg_catalog.jsonb_array_length(selected);
    if selection_count < 1 or selection_count > pg_catalog.jsonb_array_length(question.options)
       or (not question.allow_multiple and selection_count <> 1) then
      raise exception 'Invalid number of selections for question %.', question.id using errcode = '22023';
    end if;

    -- The schema guarantees unique option IDs. Only matching JSON strings count,
    -- so duplicate, foreign or non-string selections cannot match the array length.
    select pg_catalog.count(*) filter (where selected ? (o.value ->> 'id')),
           pg_catalog.jsonb_agg(
             case when selected ? (o.value ->> 'id') then
               pg_catalog.jsonb_set(o.value, '{votes}', pg_catalog.to_jsonb((o.value ->> 'votes')::numeric + 1))
             else o.value end order by o.ordinality
           )
    into matched_count, updated_options
    from pg_catalog.jsonb_array_elements(question.options) with ordinality as o;

    if matched_count <> selection_count then
      raise exception 'Invalid or duplicate option ID for question %.', question.id using errcode = '22023';
    end if;

    update public.questions
    set options = updated_options, submission_count = submission_count + 1
    where id = question.id;
  end loop;

  return target_id;
end;
$function$;

revoke all on function public.submit_survey(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.submit_survey(jsonb) to anon;

commit;

-- Read-only check. Expect RLS and anon_execute true, all other flags false.
select
  t.relname as table_name,
  t.relrowsecurity as rls_enabled,
  pg_catalog.has_function_privilege('anon', 'public.submit_survey(jsonb)', 'EXECUTE') as anon_execute,
  pg_catalog.has_function_privilege('authenticated', 'public.submit_survey(jsonb)', 'EXECUTE')
    as authenticated_execute,
  pg_catalog.has_function_privilege('service_role', 'public.submit_survey(jsonb)', 'EXECUTE')
    as service_role_execute,
  pg_catalog.has_table_privilege('anon', t.oid, 'INSERT, UPDATE, DELETE, TRUNCATE') as anon_direct_write
from pg_catalog.pg_class as t
where t.oid in ('public.surveys'::regclass, 'public.questions'::regclass);

-- Optional isolated tests. Select only BEGIN through ROLLBACK inside this comment.
/*
begin;

do $tests$
declare
  open_id uuid := gen_random_uuid();
  expired_id uuid := gen_random_uuid();
  future_id uuid := gen_random_uuid();
  single_id uuid := gen_random_uuid();
  multi_id uuid := gen_random_uuid();
  foreign_id uuid := gen_random_uuid();
  future_question_id uuid := gen_random_uuid();
  days jsonb := '[{"id":"mon","text":"Monday","votes":1},{"id":"fri","text":"Friday","votes":0}]';
  meals jsonb := '[{"id":"a","text":"Pasta","votes":0},{"id":"b","text":"Rice","votes":0},
                   {"id":"c","text":"Soup","votes":0}]';
  single_answer jsonb := jsonb_build_object('questionId', single_id, 'selectedOptionIds', jsonb_build_array('fri'));
  multi_answer jsonb := jsonb_build_object('questionId', multi_id, 'selectedOptionIds', jsonb_build_array('c','a'));
  valid jsonb := jsonb_build_object('surveyId', open_id, 'answers', jsonb_build_array(multi_answer, single_answer));
  invalid jsonb;
  before_rejections jsonb;
  after_rejections jsonb;
begin
  insert into public.surveys (id, title, category, end_date) values
    (open_id, 'Team lunch', 'Team Activities', null),
    (expired_id, 'Past lunch', 'Team Activities', clock_timestamp() - interval '1 day'),
    (future_id, 'Next lunch', 'Team Activities', clock_timestamp() + interval '1 day');

  insert into public.questions (id, survey_id, question_text, options, allow_multiple, position, submission_count)
  values
    (single_id, open_id, 'Which day?', days, false, 0, 1),
    (multi_id, open_id, 'Which meals?', meals, true, 1, 0),
    (foreign_id, expired_id, 'Which day?', days, false, 0, 1),
    (future_question_id, future_id, 'Which day?', days, false, 0, 1);

  set constraints all immediate;
  set local role anon;

  if public.submit_survey(jsonb_build_object(
    'surveyId', future_id, 'answers', jsonb_build_array(single_answer || jsonb_build_object('questionId', future_question_id))
  )) is distinct from future_id then
    raise exception 'Single choice returned the wrong survey ID.';
  end if;

  -- Two separate submissions with mixed question types, no deadline and reversed order.
  for attempt in 1..2 loop
    if public.submit_survey(valid) is distinct from open_id then
      raise exception 'Wrong survey ID on attempt %.', attempt;
    end if;
    if not exists (
      select 1 from public.questions
      where id = single_id and submission_count = 1 + attempt
        and options = jsonb_set(days, '{1,votes}', to_jsonb(attempt))
    ) or not exists (
      select 1 from public.questions
      where id = multi_id and submission_count = attempt
        and options = jsonb_set(jsonb_set(meals, '{0,votes}', to_jsonb(attempt)), '{2,votes}', to_jsonb(attempt))
    ) then
      raise exception 'Incorrect counts, option content or order on attempt %.', attempt;
    end if;
  end loop;

  if not exists (
    select 1 from public.questions where id = future_question_id and submission_count = 2
      and options = jsonb_set(days, '{1,votes}', '1')
  ) then
    raise exception 'Incorrect single choice or unrelated survey changed.';
  end if;

  select jsonb_agg(q order by q.id) into before_rejections
  from public.questions q where q.survey_id in (open_id, expired_id, future_id);

  begin
    perform public.submit_survey(valid || jsonb_build_object('surveyId', gen_random_uuid()));
    raise exception 'Unexpectedly accepted a missing survey.';
  exception when sqlstate 'PS002' then
    null;
  end;

  begin
    perform public.submit_survey(jsonb_build_object('surveyId', expired_id, 'answers',
      jsonb_build_array(single_answer || jsonb_build_object('questionId', foreign_id))));
    raise exception 'Unexpectedly accepted an expired survey.';
  exception when sqlstate 'PS001' then
    null;
  end;

  for invalid in
    select payload from (values
      (null::jsonb), ('null'::jsonb), ('[]'::jsonb), ('{}'::jsonb),
      (valid || '{"surveyId":"invalid"}'),
      (valid || '{"votes":99}'),
      (valid || '{"answers":null}'),
      (valid || '{"answers":[]}'),
      (valid || '{"answers":[null,null]}'),
      (valid || jsonb_build_object('answers', jsonb_build_array(single_answer))),
      (valid || jsonb_build_object('answers', jsonb_build_array(single_answer, single_answer))),
      (valid || jsonb_build_object('answers', jsonb_build_array(single_answer, multi_answer,
        single_answer || jsonb_build_object('questionId', foreign_id)))),
      (jsonb_set(valid, '{answers,1,questionId}', to_jsonb(foreign_id))),
      (jsonb_set(valid, '{answers,1,selectedOptionIds}', '["mon","fri"]')),
      (jsonb_set(valid, '{answers,0,votes}', '99')),
      (valid #- '{answers,0,selectedOptionIds}'),
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '"a"')),
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '[]')),
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '[null]')),
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '[{"id":"a","votes":99}]')),
      -- The second question fails after the first update. Both must roll back.
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '["a","a"]')),
      (jsonb_set(valid, '{answers,0,selectedOptionIds}', '["fri"]'))
    ) as cases(payload)
  loop
    begin
      perform public.submit_survey(invalid);
      raise exception 'Unexpectedly accepted submission: %', invalid;
    exception when invalid_parameter_value then
      null;
    end;
    select jsonb_agg(q order by q.id) into after_rejections
    from public.questions q where q.survey_id in (open_id, expired_id, future_id);
    if after_rejections is distinct from before_rejections then
      raise exception 'Rejected submission changed question data: %', invalid;
    end if;
  end loop;
end;
$tests$;

rollback;
*/
