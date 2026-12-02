alter table public.transactions
  drop constraint transactions_planned_expense_id_user_id_fkey,
  add constraint transactions_planned_expense_id_user_id_fkey
    foreign key (planned_expense_id, user_id) references public.planned_expenses(id, user_id)
    on delete set null (planned_expense_id);

create or replace function public.move_planned_expense(p_card_id uuid, p_category_id text, p_before_id uuid default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  board date;
  original_category text;
  payment_id uuid;
  peers uuid[];
  target_position bigint;
begin
  select plan_month into board from public.planned_expenses where id = p_card_id and user_id = actor;
  if not found then raise exception 'Planned expense not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':' || board::text, 0));

  select category_id into original_category from public.planned_expenses
  where id = p_card_id and user_id = actor for update;
  if not found then raise exception 'Planned expense not found'; end if;
  if p_card_id = p_before_id then return; end if;

  select id into payment_id from public.transactions
  where user_id = actor and planned_expense_id = p_card_id for update;

  select coalesce(array_agg(c.id order by c.position, c.id), '{}'::uuid[]) into peers
  from public.planned_expenses c
  where c.user_id = actor and c.plan_month = board and c.category_id = p_category_id and c.id <> p_card_id
    and exists (select 1 from public.transactions t where t.planned_expense_id = c.id) = (payment_id is not null);

  target_position := case when p_before_id is null then cardinality(peers) + 1
                          else array_position(peers, p_before_id) end;
  if target_position is null then raise exception 'That position is no longer available'; end if;

  update public.planned_expenses c
  set position = peer.rank + case when peer.rank >= target_position then 1 else 0 end
  from unnest(peers) with ordinality as peer(id, rank) where c.id = peer.id and c.user_id = actor;

  update public.planned_expenses set category_id = p_category_id, position = target_position
  where id = p_card_id and user_id = actor;

  if payment_id is not null and original_category <> p_category_id then
    update public.transactions set category_id = p_category_id where id = payment_id and user_id = actor;
  end if;
end;
$$;
