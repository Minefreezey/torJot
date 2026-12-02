create table public.ledger_categories (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]{1,64}$'),
  kind text not null check (kind in ('expense', 'income')),
  label text not null check (label = btrim(label) and char_length(label) between 1 and 48),
  sort_order integer not null default 100,
  primary key (user_id, id),
  unique (user_id, id, kind)
);

create unique index ledger_categories_unique_name
  on public.ledger_categories (user_id, kind, lower(label));

create function public.seed_ledger_categories() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ledger_categories (user_id, id, kind, label, sort_order)
  select new.id, id, kind, label, sort_order from public.categories;
  return new;
end;
$$;

create trigger seed_ledger_categories after insert on auth.users
for each row execute function public.seed_ledger_categories();

insert into public.ledger_categories (user_id, id, kind, label, sort_order)
select u.id, c.id, c.kind, c.label, c.sort_order
from auth.users u cross join public.categories c;

alter table public.transactions drop constraint transactions_category_id_kind_fkey,
  add foreign key (user_id, category_id, kind) references public.ledger_categories(user_id, id, kind);
alter table public.planned_expenses drop constraint planned_expenses_category_id_kind_fkey,
  add foreign key (user_id, category_id, kind) references public.ledger_categories(user_id, id, kind);

create index transaction_category_owner on public.transactions (user_id, category_id);
create index planned_category_owner on public.planned_expenses (user_id, category_id);

alter table public.ledger_categories enable row level security;
revoke all on public.ledger_categories from public, anon, authenticated;
grant select, delete on public.ledger_categories to authenticated;
grant insert (id, kind, label) on public.ledger_categories to authenticated;
grant update (label) on public.ledger_categories to authenticated;
create policy ledger_categories_owner on public.ledger_categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.delete_ledger_category(p_id text, p_replacement text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  category_kind text;
begin
  select kind into category_kind from public.ledger_categories
  where user_id = actor and id = p_id for update;
  if not found then return; end if;

  if p_replacement is not null then
    perform 1 from public.ledger_categories
    where user_id = actor and id = p_replacement and kind = category_kind and id <> p_id for key share;
    if not found then raise exception 'Choose a different category of the same type'; end if;
    update public.transactions set category_id = p_replacement where user_id = actor and category_id = p_id;
    update public.planned_expenses set category_id = p_replacement where user_id = actor and category_id = p_id;
  elsif exists (select 1 from public.transactions where user_id = actor and category_id = p_id)
     or exists (select 1 from public.planned_expenses where user_id = actor and category_id = p_id) then
    raise exception 'This category is in use. Choose a replacement category.' using errcode = '23503';
  end if;

  delete from public.ledger_categories where user_id = actor and id = p_id;
end;
$$;

revoke all on function public.seed_ledger_categories() from public, anon, authenticated;
revoke all on function public.delete_ledger_category(text, text) from public, anon, authenticated;
grant execute on function public.delete_ledger_category(text, text) to authenticated;
