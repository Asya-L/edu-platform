-- Expiring tab leases and a bounded index of changed IDs. No duplicate board content.
create table edu_private.board_presence (
  board_id uuid references public.edu_boards on delete cascade,
  user_id uuid references auth.users on delete cascade,
  tab uuid, teacher boolean not null, visible boolean not null,
  seen_at timestamptz not null, viewport jsonb, shown_at timestamptz,
  primary key(board_id,user_id,tab)
);
create index board_presence_user_id on edu_private.board_presence(user_id);
create index board_presence_seen_at on edu_private.board_presence(seen_at);
create table edu_private.board_changes (
  board_id uuid references public.edu_boards on delete cascade,
  revision bigint, touched text[] not null, confirmed uuid[] not null,
  primary key(board_id,revision)
);
alter table edu_private.board_presence enable row level security;
alter table edu_private.board_changes enable row level security;
revoke all on edu_private.board_presence,edu_private.board_changes from public,anon,authenticated;

create function edu_private.board_exchange(
  p_board uuid,p_tab uuid,p_visible boolean,p_revision bigint,p_since timestamptz,
  p_batch uuid,p_ops jsonb,p_ids uuid[],p_view jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid(); teacher_role boolean; ts timestamptz := clock_timestamp();
  rev bigint; stamp timestamptz; snapshot jsonb; before_rev bigint; answer jsonb := '{}';
  changed text[]; positions jsonb; n bigint; peer text; shown jsonb;
begin
  if actor is null or not coalesce(public.edu_can_board(p_board::text),false)
    or not exists(select 1 from public.edu_boards where id=p_board)
  then raise insufficient_privilege using message='Not allowed'; end if;
  if p_batch is not null then
    -- Keep the original write lock, validation and retry semantics, including old tabs.
    if cardinality(p_ids) is distinct from jsonb_array_length(p_ops) or p_ids is null
      then raise invalid_parameter_value using message='Invalid operation IDs'; end if;
    select revision into before_rev from public.edu_boards where id=p_board for update;
    perform public.edu_board_apply(p_board,p_batch,p_ops);
    select revision into rev from public.edu_boards where id=p_board;
    if rev>before_rev then
      select array(select distinct case when op->>'k'='del' then el#>>'{}' else el->>'id' end
        from jsonb_array_elements(p_ops) op cross join lateral jsonb_array_elements(
          case op->>'k' when 'del' then op->'ids' when 'bg' then '[]'::jsonb else op->'els' end) el)
        into changed;
      insert into edu_private.board_changes values(p_board,rev,changed,p_ids);
      delete from edu_private.board_changes where board_id=p_board and revision<=rev-48;
    end if;
  else
    teacher_role := public.edu_is_teacher();
    if p_view is not null and (not teacher_role or octet_length(p_view::text)>256
        or jsonb_typeof(p_view->'x') is distinct from 'number' or jsonb_typeof(p_view->'y') is distinct from 'number'
        or jsonb_typeof(p_view->'z') is distinct from 'number' or jsonb_typeof(p_view->'token') is distinct from 'string')
      then raise invalid_parameter_value using message='Invalid view'; end if;
    if not exists(select 1 from edu_private.board_presence where board_id=p_board and user_id=actor
        and tab=p_tab and visible=p_visible and teacher=teacher_role and seen_at>ts-interval '4 seconds') or p_view is not null then
      delete from edu_private.board_presence where seen_at<ts-interval '90 seconds';
      insert into edu_private.board_presence as prev values
        (p_board,actor,p_tab,teacher_role,p_visible,ts,p_view,case when p_view is not null then ts end)
      on conflict (board_id,user_id,tab) do update set seen_at=ts,visible=p_visible,teacher=teacher_role,
        viewport=coalesce(p_view,prev.viewport),shown_at=coalesce(excluded.shown_at,prev.shown_at)
        where prev.seen_at<ts;
    end if;
    select case when bool_or(visible) then 'active' when count(*)>0 then 'background' else 'absent' end
      into peer from edu_private.board_presence
      where board_id=p_board and user_id<>actor and teacher<>teacher_role
        and seen_at>ts-case when visible then interval '15 seconds' else interval '75 seconds' end;
    if not teacher_role then
      select viewport into shown from edu_private.board_presence where board_id=p_board and teacher
        and shown_at>ts-interval '15 seconds' order by shown_at desc limit 1;
    end if;
    answer := jsonb_build_object('peer',peer,'view',shown);
  end if;

  select b.revision,b.updated_at,b.data into rev,stamp,snapshot from public.edu_boards b where b.id=p_board;
  answer := answer || jsonb_build_object('revision',rev,'updated_at',stamp);
  if rev=p_revision and stamp=p_since then return answer; end if;
  if p_revision>=0 and p_revision<rev and p_revision>=rev-48 then
    select count(*) into n from edu_private.board_changes
      where board_id=p_board and revision>p_revision and revision<=rev;
    if n=rev-p_revision then
      select array(select distinct unnest(touched) from edu_private.board_changes
        where board_id=p_board and revision>p_revision and revision<=rev) into changed;
      select coalesce(jsonb_agg(jsonb_build_array(e.pos-1,e.el) order by e.pos),'[]'::jsonb)
        into positions from jsonb_array_elements(snapshot->'els') with ordinality e(el,pos)
        where e.el->>'id'=any(changed);
      return answer || jsonb_build_object('patch',jsonb_build_object('from',p_revision,'ids',changed,
        'items',positions,'bg',snapshot->'bg'),'confirmed',array(select unnest(confirmed)
          from edu_private.board_changes where board_id=p_board and revision>p_revision and revision<=rev));
    end if;
  end if;
  -- Older clients and long disconnections can leave a gap in the ID index.
  return answer || jsonb_build_object('data',snapshot);
end $$;

create function public.edu_board_exchange(
  p_board uuid,p_tab uuid,p_visible boolean,p_revision bigint,p_since timestamptz,
  p_batch uuid default null,p_ops jsonb default null,p_ids uuid[] default null,p_view jsonb default null
) returns jsonb language sql security invoker set search_path='' as $$
  select edu_private.board_exchange(p_board,p_tab,p_visible,p_revision,p_since,p_batch,p_ops,p_ids,p_view);
$$;
revoke all on function edu_private.board_exchange(uuid,uuid,boolean,bigint,timestamptz,uuid,jsonb,uuid[],jsonb) from public,anon;
revoke all on function public.edu_board_exchange(uuid,uuid,boolean,bigint,timestamptz,uuid,jsonb,uuid[],jsonb) from public,anon;
grant execute on function edu_private.board_exchange(uuid,uuid,boolean,bigint,timestamptz,uuid,jsonb,uuid[],jsonb) to authenticated;
grant execute on function public.edu_board_exchange(uuid,uuid,boolean,bigint,timestamptz,uuid,jsonb,uuid[],jsonb) to authenticated;
