create table if not exists public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  primary key (user_id, id)
);

create table if not exists public.parameters (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  category_id text not null,
  name text not null,
  type text not null check (type in ('text', 'number', 'select')),
  options jsonb not null default '[]'::jsonb,
  primary key (user_id, id),
  foreign key (user_id, category_id)
    references public.categories(user_id, id) on delete cascade,
  check (jsonb_typeof(options) = 'array')
);

create table if not exists public.prompts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  category_id text not null,
  title text not null,
  text text not null,
  parameter_values jsonb not null default '{}'::jsonb,
  tags jsonb not null default '[]'::jsonb,
  favorite boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id),
  foreign key (user_id, category_id)
    references public.categories(user_id, id) on delete cascade,
  check (jsonb_typeof(parameter_values) = 'object'),
  check (jsonb_typeof(tags) = 'array')
);

alter table public.categories enable row level security;
alter table public.parameters enable row level security;
alter table public.prompts enable row level security;

grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.parameters to authenticated;
grant select, insert, update, delete on public.prompts to authenticated;

drop policy if exists "Users manage their own categories" on public.categories;
create policy "Users manage their own categories"
  on public.categories for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own parameters" on public.parameters;
create policy "Users manage their own parameters"
  on public.parameters for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own prompts" on public.prompts;
create policy "Users manage their own prompts"
  on public.prompts for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.replace_promptly_library(
  p_categories jsonb,
  p_parameters jsonb,
  p_prompts jsonb
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  delete from public.prompts where user_id = auth.uid();
  delete from public.parameters where user_id = auth.uid();
  delete from public.categories where user_id = auth.uid();

  insert into public.categories (user_id, id, name)
  select auth.uid(), item.id, item.name
  from jsonb_to_recordset(coalesce(p_categories, '[]'::jsonb)) as item(id text, name text);

  insert into public.parameters (user_id, id, category_id, name, type, options)
  select auth.uid(), item.id, item.category_id, item.name, item.type, coalesce(item.options, '[]'::jsonb)
  from jsonb_to_recordset(coalesce(p_parameters, '[]'::jsonb))
    as item(id text, category_id text, name text, type text, options jsonb);

  insert into public.prompts (
    user_id, id, category_id, title, text, parameter_values, tags, favorite, created_at, updated_at
  )
  select auth.uid(), item.id, item.category_id, item.title, item.text,
    coalesce(item.parameter_values, '{}'::jsonb), coalesce(item.tags, '[]'::jsonb),
    item.favorite, item.created_at, item.updated_at
  from jsonb_to_recordset(coalesce(p_prompts, '[]'::jsonb))
    as item(
      id text, category_id text, title text, text text, parameter_values jsonb,
      tags jsonb, favorite boolean, created_at timestamptz, updated_at timestamptz
    );
end;
$$;

revoke all on function public.replace_promptly_library(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.replace_promptly_library(jsonb, jsonb, jsonb) to authenticated;
