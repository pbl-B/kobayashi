
begin;

-- =========================================
-- 1. 非公開スキーマの作成
-- =========================================

create schema if not exists lost_item_private
authorization postgres;

alter schema lost_item_private owner to postgres;

revoke all on schema lost_item_private
from public, anon, authenticated, service_role;

-- =========================================
-- 2. 非公開スキーマに実処理関数を作成
--    SECURITY DEFINERで実行
-- =========================================

create or replace function lost_item_private.complete_lost_item_return(
  p_item_id bigint,
  p_application_id bigint default null,
  p_recipient_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_item public.lost_items%rowtype;
  v_application public.applications%rowtype;
  v_recipient uuid;
  v_returned_at timestamptz;
  v_rows integer;
begin
  if v_actor is null then
    raise sqlstate 'PT401'
      using message = 'AUTHENTICATION_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.users
    where user_id = v_actor
      and role = 'admin'
  ) then
    raise sqlstate 'PT403'
      using message = 'ADMIN_REQUIRED';
  end if;

  if p_item_id is null then
    raise sqlstate 'PT400'
      using message = 'ITEM_ID_REQUIRED';
  end if;

  select *
  into v_item
  from public.lost_items
  where item_id = p_item_id
  for update;

  if not found then
    raise sqlstate 'PT404'
      using message = 'ITEM_NOT_FOUND_OR_NOT_VISIBLE';
  end if;

  if v_item.status = 'returned' then
    raise sqlstate 'PT409'
      using message = 'ITEM_ALREADY_RETURNED';
  end if;

  if v_item.status is distinct from 'stored' then
    raise sqlstate 'PT409'
      using message = 'ITEM_NOT_STORED';
  end if;

  if v_item.returned_at is not null
     or v_item.returned_to is not null then
    raise sqlstate 'PT409'
      using message = 'INCONSISTENT_RETURN_FIELDS';
  end if;

  if p_application_id is not null then

    select *
    into v_application
    from public.applications
    where application_id = p_application_id
    for update;

    if not found then
      raise sqlstate 'PT404'
        using message = 'APPLICATION_NOT_FOUND_OR_NOT_VISIBLE';
    end if;

    if v_application.item_id is distinct from p_item_id then
      raise sqlstate 'PT409'
        using message = 'APPLICATION_ITEM_MISMATCH';
    end if;

    if v_application.status is null
       or v_application.status not in
          ('pending', 'contacted', 'scheduled') then
      raise sqlstate 'PT409'
        using message = 'APPLICATION_NOT_ACTIVE';
    end if;

    v_recipient := v_application.user_id;

    if v_recipient is null then
      raise sqlstate 'PT409'
        using message = 'APPLICATION_RECIPIENT_MISSING';
    end if;

    if p_recipient_user_id is not null
       and p_recipient_user_id <> v_recipient then
      raise sqlstate 'PT409'
        using message = 'RECIPIENT_MISMATCH';
    end if;

    if not exists (
      select 1
      from public.users
      where user_id = v_recipient
    ) then
      raise sqlstate 'PT404'
        using message = 'RECIPIENT_NOT_FOUND_OR_NOT_VISIBLE';
    end if;

  else

    v_recipient := p_recipient_user_id;

    if v_recipient is null then
      raise sqlstate 'PT400'
        using message = 'RECIPIENT_REQUIRED';
    end if;

    if not exists (
      select 1
      from public.users
      where user_id = v_recipient
        and role = 'student'
    ) then
      raise sqlstate 'PT404'
        using message = 'STUDENT_RECIPIENT_NOT_FOUND_OR_NOT_VISIBLE';
    end if;

    if exists (
      select 1
      from public.applications
      where item_id = p_item_id
        and user_id = v_recipient
        and status in ('pending', 'contacted', 'scheduled')
    ) then
      raise sqlstate 'PT409'
        using message = 'APPLICATION_SELECTION_REQUIRED';
    end if;

  end if;

  v_returned_at := pg_catalog.clock_timestamp();

  update public.lost_items
  set
    status = 'returned',
    returned_at = v_returned_at,
    returned_to = v_recipient
  where item_id = p_item_id
    and status = 'stored'
  returning * into v_item;

  get diagnostics v_rows = row_count;

  if v_rows <> 1
     or v_item.status is distinct from 'returned'
     or v_item.returned_at is distinct from v_returned_at
     or v_item.returned_to is distinct from v_recipient then
    raise sqlstate 'PT409'
      using message = 'ITEM_RETURN_NOT_APPLIED';
  end if;

  if p_application_id is not null then

    update public.applications
    set status = 'completed'
    where application_id = p_application_id
      and item_id = p_item_id
      and user_id = v_recipient
      and status in ('pending', 'contacted', 'scheduled')
    returning * into v_application;

    get diagnostics v_rows = row_count;

    if v_rows <> 1
       or v_application.status is distinct from 'completed' then
      raise sqlstate 'PT409'
        using message = 'APPLICATION_COMPLETION_NOT_APPLIED';
    end if;

  end if;

  return pg_catalog.jsonb_build_object(
    'item_id', p_item_id::text,
    'status', v_item.status,
    'returned_at', v_item.returned_at,
    'returned_to', v_item.returned_to,
    'application_id', p_application_id::text,
    'application_status',
      case
        when p_application_id is null then null
        else v_application.status
      end
  );

end;
$$;

alter function lost_item_private.complete_lost_item_return(
  bigint, bigint, uuid
) owner to postgres;

revoke all on function
  lost_item_private.complete_lost_item_return(bigint, bigint, uuid)
from public, anon, authenticated, service_role;

-- INVOKER側から呼び出すための権限
grant usage on schema lost_item_private to authenticated;

grant execute on function
  lost_item_private.complete_lost_item_return(bigint, bigint, uuid)
to authenticated;

comment on function
  lost_item_private.complete_lost_item_return(bigint, bigint, uuid)
is 'Private SECURITY DEFINER function for admin-confirmed item return.';


-- =========================================
-- 3. public側の関数をラッパーに置き換える
--    SECURITY INVOKERのままにする
-- =========================================

create or replace function public.complete_lost_item_return(
  p_item_id bigint,
  p_application_id bigint default null,
  p_recipient_user_id uuid default null
)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select lost_item_private.complete_lost_item_return(
    p_item_id,
    p_application_id,
    p_recipient_user_id
  );
$$;

alter function public.complete_lost_item_return(
  bigint, bigint, uuid
) owner to postgres;

revoke all on function
  public.complete_lost_item_return(bigint, bigint, uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.complete_lost_item_return(bigint, bigint, uuid)
to authenticated;

comment on function
  public.complete_lost_item_return(bigint, bigint, uuid)
is 'SECURITY INVOKER wrapper calling the private SECURITY DEFINER return function.';


-- =========================================
-- 4. lost_itemsの通常UPDATE権限を制限
--    返却関連カラムは通常UPDATE不可
-- =========================================

revoke update on table public.lost_items
from authenticated;

-- 既存の個別カラム権限も念のため取り消す
revoke update (
  item_id,
  registered_by,
  item_name,
  description,
  image_path,
  found_date,
  found_location,
  storage_location,
  status,
  created_at,
  returned_at,
  returned_to
)
on table public.lost_items
from authenticated;

-- 通常編集を許可するカラムだけ再付与
grant update (
  item_name,
  description,
  image_path,
  found_date,
  found_location,
  storage_location
)
on table public.lost_items
to authenticated;


-- =========================================
-- 5. PostgRESTのスキーマ情報を更新
-- =========================================

notify pgrst, 'reload schema';

commit;
