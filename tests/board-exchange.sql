-- Real database regressions. Fixtures are rolled back on success and failure.
do $test$
declare
  u uuid := gen_random_uuid(); teacher uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  sid uuid; bid uuid; big uuid; batch1 uuid := gen_random_uuid(); j jsonb;
  tab1 uuid := gen_random_uuid(); tab2 uuid := gen_random_uuid(); op uuid := gen_random_uuid(); stamp timestamptz;
begin
  begin
    insert into auth.users(id,instance_id,aud,role,email,created_at,updated_at)
    select id,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
      'board-regression-'||id::text||'@example.invalid',now(),now() from unnest(array[u,teacher,outsider]) id;
    update public.edu_profiles set role='teacher' where user_id=teacher;
    insert into public.edu_students(user_id,name) values(u,'Board regression') returning id into sid;
    insert into public.edu_boards(student_id,title) values(sid,'Regression board') returning id into bid;
    insert into public.edu_boards(student_id,title,data)
      select sid,'Synthetic large board',jsonb_build_object('bg','grid','els',
        jsonb_agg(jsonb_build_object('id',i::text,'t','text','txt',repeat('x',400)) order by i))
        from generate_series(1,1300) i returning id into big;
    perform set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true);
    perform set_config('request.jwt.claim.sub',u::text,true);
    execute 'set local role authenticated';
    j := public.edu_board_exchange(big,tab1,true,0,null,gen_random_uuid(),
      '[{"k":"add","els":[{"id":"stroke","t":"pt","x":10,"y":20}]}]',array[gen_random_uuid()]);
    if j->'patch'->'items'->0->>0 is distinct from '1300' or octet_length(j::text)>1000
      then raise exception 'One stroke should not transfer 1300 earlier objects'; end if;
    j := public.edu_board_exchange(bid,tab1,true,0,null);
    if j->>'peer' is distinct from 'absent' then raise exception 'Unexpected peer'; end if;
    stamp := (j->>'updated_at')::timestamptz;
    begin
      perform public.edu_board_exchange(bid,tab1,true,0,stamp,p_view=>'{"x":0,"y":0,"z":1,"token":"a"}');
      raise exception 'Student moved teacher viewport';
    exception when invalid_parameter_value then null; end;
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',teacher::text,true);
    execute 'set local role authenticated';
    j := public.edu_board_exchange(bid,tab2,true,0,stamp,p_view=>'{"x":0,"y":0,"z":1,"token":"a"}');
    if j->>'peer' is distinct from 'active' or j ? 'data' or j ? 'patch' then raise exception 'Active peer or empty poll failed'; end if;
    j := public.edu_board_exchange(bid,tab2,true,0,stamp,batch1,'[{"k":"add","els":[{"id":"a"},{"id":"b"}]}]',array[op]);
    if j->'patch'->'items' is distinct from '[[0,{"id":"a"}],[1,{"id":"b"}]]'::jsonb then raise exception 'Wrong patch %',j; end if;
    j := public.edu_board_exchange(bid,tab2,true,0,stamp,batch1,'[{"k":"del","ids":["a"]}]',array[op]);
    if j->>'revision' is distinct from '1' then raise exception 'Duplicate applied'; end if;
    j := public.edu_board_exchange(bid,tab2,true,1,stamp,gen_random_uuid(),
      '[{"k":"del","ids":["a"]},{"k":"upd","els":[{"id":"b","x":7}]},{"k":"bg","bg":"plain"}]',
      array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()]);
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',u::text,true);
    execute 'set local role authenticated';
    j := public.edu_board_exchange(bid,tab1,false,0,stamp);
    if j->'patch'->'items' is distinct from '[[0,{"id":"b","x":7}]]'::jsonb
       or j->'patch'->>'bg' is distinct from 'plain' or not (j->'confirmed' ? op::text)
       or j->'view'->>'token' is distinct from 'a' then raise exception 'Missed changes %',j; end if;
    perform public.edu_board_apply(bid,gen_random_uuid(),'[{"k":"bg","bg":"grid"}]');
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',teacher::text,true);
    execute 'set local role authenticated';
    j := public.edu_board_exchange(bid,tab2,true,1,stamp);
    if j->>'peer' is distinct from 'background' or j->'data'->>'bg' is distinct from 'grid' then raise exception 'Missing background or legacy fallback'; end if;
    execute 'reset role';
    update edu_private.board_presence set seen_at=clock_timestamp()-interval '80 seconds' where board_id=bid and user_id=u;
    execute 'set local role authenticated';
    j := public.edu_board_exchange(bid,tab2,true,3,stamp);
    if j->>'peer' is distinct from 'absent' then raise exception 'Expired peer still visible'; end if;
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',outsider::text,true);
    execute 'set local role authenticated';
    begin
      perform public.edu_board_exchange(bid,tab1,true,0,stamp);
      raise exception 'Unrelated student had access';
    exception when insufficient_privilege then null; end;
    execute 'reset role';
    execute 'set local role anon';
    begin
      perform public.edu_board_exchange(bid,tab1,true,0,stamp);
      raise exception 'Anonymous access allowed';
    exception when insufficient_privilege then null; end;
    execute 'reset role';
    raise sqlstate 'PT001' using message='rollback board fixtures';
  exception when sqlstate 'PT001' then null;
  end;
end $test$;
select 'PASS board presence, incremental changes, replay, compatibility and isolation' as result;
