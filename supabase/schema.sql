-- Initial setup for a Supabase project without Poll App tables.
begin;

create schema if not exists private;

create function private.valid_answer_options(items jsonb)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when jsonb_typeof(items) <> 'array' then false
    when jsonb_array_length(items) not between 2 and 6 then false
    else (
      -- Every entry must be valid and contribute a distinct ID.
      select count(distinct item ->> 'id') = jsonb_array_length(items)
      from jsonb_array_elements(items) as options(item)
      where jsonb_typeof(item) = 'object'
        and jsonb_typeof(item -> 'id') = 'string'
        and (item ->> 'id') ~ '[^[:space:]]'
        and jsonb_typeof(item -> 'text') = 'string'
        and (item ->> 'text') ~ '[^[:space:]]'
        and jsonb_typeof(item -> 'votes') = 'number'
        and (item ->> 'votes') ~ '^[0-9]+$'
    )
  end;
$$;

create table public.surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title ~ '[^[:space:]]'),
  description text,
  category text not null check (category ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  end_date timestamptz
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id),
  question_text text not null check (question_text ~ '[^[:space:]]'),
  options jsonb not null check (private.valid_answer_options(options)),
  allow_multiple boolean not null default false,
  position integer not null check (position >= 0),
  submission_count integer not null default 0 check (submission_count >= 0),
  unique (survey_id, position)
);

-- A survey and its first question can be inserted in the same transaction.
create function private.require_survey_question()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_id uuid;
begin
  if tg_table_name = 'surveys' then
    target_id := new.id;
  else
    target_id := old.survey_id;
    -- Serialize concurrent removals from the same survey.
    perform 1 from public.surveys where id = target_id for no key update;
  end if;

  if exists (select 1 from public.surveys where id = target_id)
     and not exists (select 1 from public.questions where survey_id = target_id) then
    raise exception 'A survey must have at least one question.' using errcode = '23514';
  end if;
  return null;
end;
$$;

create constraint trigger survey_requires_question
after insert or update of id on public.surveys
deferrable initially deferred
for each row execute function private.require_survey_question();

create constraint trigger survey_keeps_question
after delete or update of survey_id on public.questions
deferrable initially deferred
for each row execute function private.require_survey_question();

alter table public.surveys enable row level security;
alter table public.questions enable row level security;

revoke execute on function private.valid_answer_options(jsonb), private.require_survey_question()
  from public, anon, authenticated;
revoke all on table public.surveys, public.questions from public, anon, authenticated;
grant select on table public.surveys, public.questions to anon;

create policy surveys_public_read on public.surveys
  for select to anon using (true);

create policy questions_public_read on public.questions
  for select to anon using (true);

alter publication supabase_realtime add table public.surveys, public.questions;

commit;

-- This read-only check can be run again on its own.
select
  t.tablename,
  t.rowsecurity as rls_enabled,
  has_table_privilege('anon', 'public.' || t.tablename, 'SELECT') as anon_select,
  has_table_privilege('anon', 'public.' || t.tablename, 'INSERT, UPDATE, DELETE, TRUNCATE') as anon_write,
  exists (
    select 1 from pg_policies p
    where p.schemaname = t.schemaname and p.tablename = t.tablename
      and p.cmd = 'SELECT' and 'anon' = any (p.roles)
  ) as anon_read_policy,
  exists (
    select 1 from pg_publication_tables p
    where p.schemaname = t.schemaname and p.tablename = t.tablename
      and p.pubname = 'supabase_realtime'
  ) as realtime_enabled
from pg_tables t
where t.schemaname = 'public' and t.tablename in ('surveys', 'questions')
order by t.tablename;
