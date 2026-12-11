-- REAL PLAYERS · schema.sql (consolidated, v3) · run ONCE on a fresh Supabase project (SQL Editor).
-- v4: no demo data in this file (see seed_demo.sql for development only). Includes login/profiles, tournaments, results, leaderboard, referrals, admin operations, sponsor prizes, disputes, audit log.
-- PAYMENTS ARE INTENTIONALLY ABSENT. When legally approved, add a separate `payments` schema in a new migration
-- (own ledger, provider webhooks, idempotency keys). Core tables here carry only three neutral hooks:
--   tournaments.entry_fee_minor (locked to 0), app_settings.real_money_enabled (false), coin_ledger (virtual coins only).

create type app_role as enum ('player','admin');
create sequence player_seq start 100001;

create table app_settings(key text primary key, value jsonb not null, updated_at timestamptz not null default now());
insert into app_settings values ('real_money_enabled','false'::jsonb),('require_age_confirmation','true'::jsonb);

create table profiles(
  id uuid primary key references auth.users on delete cascade,
  player_id text unique not null default 'RP-'||nextval('player_seq'),
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  game_uid text check (game_uid is null or game_uid ~ '^[A-Za-z0-9]{5,25}$'),
  role app_role not null default 'player',
  coins int not null default 0 check (coins>=0),                       -- VIRTUAL coins, cached balance of coin_ledger
  points int not null default 0, xp int not null default 0,
  referral_code text unique not null default upper(substr(md5(random()::text||clock_timestamp()::text),1,8)),
  referred_by uuid references profiles(id),
  terms_accepted_at timestamptz, age_confirmed_at timestamptz,         -- self-declaration; real KYC is NOT implemented
  game_uid_verified boolean not null default false,                    -- set only by admins (admin_verify_uid)
  uid_verify_requested_at timestamptz,                                  -- player asked admins to verify the Game UID
  banned boolean not null default false, ban_reason text,
  created_at timestamptz not null default now());
create unique index profiles_username_u on profiles(lower(username));
create unique index profiles_gameuid_u on profiles(lower(game_uid)) where game_uid is not null;

create table coin_ledger(                                              -- append-only history of virtual coins
  id bigserial primary key, user_id uuid not null references profiles on delete cascade,
  amount int not null check (amount<>0), reason text not null, ref text unique, created_at timestamptz not null default now());

create table tournaments(
  id bigserial primary key, game text not null,
  mode text not null check (mode in ('Solo','Duo','Squad','1v1','League')),
  team_size int not null default 1 check (team_size in (1,2,4)),
  capacity int not null default 48 check (capacity between 2 and 100),
  map text not null default 'TBD', prize_pool text not null default 'Sponsor prize',
  entry_fee_minor int not null default 0,
  constraint t_free_only check (entry_fee_minor=0),                    -- drop ONLY after legal + provider approval
  starts_at timestamptz not null,
  status text not null default 'open' check (status in ('open','full','live','finished','cancelled')));
create index on tournaments(status,starts_at);
create table tournament_rooms(tournament_id bigint primary key references tournaments on delete cascade, room_id text, room_password text);
create table registrations(
  id bigserial primary key, tournament_id bigint not null references tournaments on delete cascade,
  user_id uuid not null references profiles on delete cascade, created_at timestamptz default now(), unique(tournament_id,user_id));
create index on registrations(user_id);
create table match_results(
  id bigserial primary key, tournament_id bigint not null references tournaments,
  user_id uuid not null references profiles, kills int not null check (kills>=0), placement int not null check (placement>=1),
  screenshot_path text, status text not null default 'pending' check (status in ('pending','verified','rejected')),
  verified_by uuid references profiles, verified_at timestamptz, created_at timestamptz default now(), unique(tournament_id,user_id));
create index on match_results(status);
create table points_ledger(
  id bigserial primary key, user_id uuid not null references profiles, result_id bigint unique references match_results,
  points int not null, reason text, created_by uuid references profiles, created_at timestamptz default now());
create index on points_ledger(created_at,user_id);
create table referrals(
  id bigserial primary key, referrer_id uuid not null references profiles, referred_id uuid unique not null references profiles,
  status text not null default 'pending' check (status in ('pending','rewarded')), created_at timestamptz default now(), rewarded_at timestamptz);
create table disputes(
  id bigserial primary key, user_id uuid not null references profiles, tournament_id bigint references tournaments,
  kind text not null default 'result' check (kind in ('result','tournament','payment','other')),
  message text not null check (length(message) between 5 and 1000),
  status text not null default 'open' check (status in ('open','resolved','rejected')),
  admin_note text, resolved_by uuid references profiles, resolved_at timestamptz, created_at timestamptz not null default now());
create table sponsors(id bigserial primary key, name text not null, contact text, created_at timestamptz default now());
create table prizes(                                                   -- sponsor-funded; paid by the sponsor OFF-platform
  id bigserial primary key, tournament_id bigint not null references tournaments, sponsor_id bigint not null references sponsors,
  label text not null, amount numeric(12,2) not null check (amount>=0), created_at timestamptz default now());
create table prize_awards(
  id bigserial primary key, prize_id bigint not null references prizes, user_id uuid not null references profiles,
  amount numeric(12,2) not null check (amount>0), status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  reference text, paid_at timestamptz, paid_by uuid references profiles, created_at timestamptz default now());
create table audit_logs(
  id bigserial primary key, actor uuid references profiles on delete set null, action text not null, entity text, entity_id text,
  details jsonb, created_at timestamptz not null default now());

-- ===== helpers =====
create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
create function setting_on(p_key text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select (value #>> '{}')::boolean from app_settings where key=p_key),false) $$;
create function audit(p_action text,p_entity text,p_id text,p_details jsonb default null) returns void language sql security definer set search_path=public as
$$ insert into audit_logs(actor,action,entity,entity_id,details) values(auth.uid(),p_action,p_entity,p_id,p_details) $$;
create function grant_coins(p_user uuid,p_amount int,p_reason text,p_ref text) returns void language plpgsql security definer set search_path=public as $$
declare n int;
begin
  insert into coin_ledger(user_id,amount,reason,ref) values(p_user,p_amount,p_reason,p_ref) on conflict(ref) do nothing;
  get diagnostics n=row_count;
  if n=1 then update profiles set coins=coins+p_amount where id=p_user; end if;   -- duplicate refs can never pay twice
end $$;

-- ===== triggers =====
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare uname text; ref uuid; sfx text:=substr(replace(new.id::text,'-',''),1,5);
        ok boolean:=coalesce(new.raw_user_meta_data->>'age_ok','')='true' and coalesce(new.raw_user_meta_data->>'terms_ok','')='true';
begin
  uname:=left(regexp_replace(coalesce(new.raw_user_meta_data->>'username',''),'[^A-Za-z0-9_]','','g'),15);
  if length(uname)<3 then uname:='player'||sfx; end if;
  if exists(select 1 from profiles where lower(username)=lower(uname)) then uname:=uname||sfx; end if;
  select id into ref from profiles where referral_code=upper(coalesce(new.raw_user_meta_data->>'ref',''));
  insert into profiles(id,username,referred_by,terms_accepted_at,age_confirmed_at) values(new.id,uname,ref,case when ok then now() end,case when ok then now() end);
  perform grant_coins(new.id,100,'signup_bonus','signup:'||new.id);
  if ref is not null then insert into referrals(referrer_id,referred_id) values(ref,new.id); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function set_team_size() returns trigger language plpgsql as $$
begin
  new.team_size:=case new.mode when 'Duo' then 2 when 'Squad' then 4 else 1 end;
  if tg_op='UPDATE' and new.capacity<(select count(*) from registrations where tournament_id=new.id) then raise exception 'Slots cannot be less than registered players'; end if;
  return new;
end $$;
create trigger t_team before insert or update on tournaments for each row execute function set_team_size();

create function lock_game_uid() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.game_uid is not null and new.game_uid is distinct from old.game_uid and exists(
     select 1 from registrations r join tournaments t on t.id=r.tournament_id where r.user_id=new.id and t.status in ('open','full','live'))
  then raise exception 'Game UID is locked while you are registered in an active tournament'; end if;
  if new.game_uid is distinct from old.game_uid then new.game_uid_verified:=false; new.uid_verify_requested_at:=null; end if;   -- changed UID must be re-verified
  return new;
end $$;
create trigger p_uid before update of game_uid on profiles for each row execute function lock_game_uid();

create function log_row() returns trigger language plpgsql security definer set search_path=public as $$
declare r jsonb;
begin
  if tg_op='DELETE' then r:=to_jsonb(old)-'room_password'; else r:=to_jsonb(new)-'room_password'; end if;
  if auth.uid() is not null and is_admin() then perform audit(lower(tg_op),tg_table_name,coalesce(r->>'id',r->>'tournament_id'),r); end if;
  return null;
end $$;
create trigger a_t after insert or update or delete on tournaments for each row execute function log_row();
create trigger a_r after insert or update or delete on tournament_rooms for each row execute function log_row();
create trigger a_m after insert or update or delete on match_results for each row execute function log_row();
create trigger a_s after insert or update or delete on sponsors for each row execute function log_row();
create trigger a_p after insert or update or delete on prizes for each row execute function log_row();
create trigger a_a after insert or update or delete on prize_awards for each row execute function log_row();
create trigger a_d after insert or update or delete on disputes for each row execute function log_row();

-- ===== player functions =====
create function accept_terms() returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Please login first'; end if;
  update profiles set terms_accepted_at=coalesce(terms_accepted_at,now()), age_confirmed_at=coalesce(age_confirmed_at,now()) where id=auth.uid();
end $$;

create function join_tournament(p_tournament bigint) returns void language plpgsql security definer set search_path=public as $$
declare t tournaments; n int;
begin
  if auth.uid() is null then raise exception 'Please login first'; end if;
  if (select banned from profiles where id=auth.uid()) then raise exception 'Your account is suspended'; end if;
  if setting_on('require_age_confirmation') and exists(select 1 from profiles where id=auth.uid() and (age_confirmed_at is null or terms_accepted_at is null))
    then raise exception 'Please confirm you are 18+ and accept the Terms first'; end if;
  if (select game_uid from profiles where id=auth.uid()) is null then raise exception 'Add your Game UID in Profile first'; end if;
  if not exists(select 1 from profiles where id=auth.uid() and game_uid is not null and game_uid_verified=true)
    then raise exception 'Please get your Game UID verified first'; end if;
  select * into t from tournaments where id=p_tournament for update;
  if not found or t.status<>'open' then raise exception 'Registration is closed'; end if;
  if now()>=t.starts_at then raise exception 'Late entry is blocked'; end if;
  if t.entry_fee_minor>0 and not setting_on('real_money_enabled') then raise exception 'Paid entry is disabled'; end if;
  select count(*) into n from registrations where tournament_id=p_tournament;
  if n>=t.capacity then raise exception 'All slots are full'; end if;
  begin insert into registrations(tournament_id,user_id) values(p_tournament,auth.uid());
  exception when unique_violation then raise exception 'You already joined this tournament'; end;
  if n+1>=t.capacity then update tournaments set status='full' where id=p_tournament; end if;
end $$;

create function leaderboard_period(p_days int) returns table(player_id text, username text, points bigint)
language sql stable security definer set search_path=public as $$
  select p.player_id,p.username,sum(l.points)::bigint from profiles p join points_ledger l on l.user_id=p.id
  where not p.banned and (p_days is null or l.created_at>now()-make_interval(days=>p_days))
  group by p.player_id,p.username having sum(l.points)>0 order by 3 desc limit 100 $$;

-- ===== admin functions (each re-checks is_admin() on the server) =====
create function admin_save_result(p_tournament bigint,p_user uuid,p_kills int,p_placement int,p_path text) returns void language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if not exists(select 1 from registrations where tournament_id=p_tournament and user_id=p_user) then raise exception 'Player is not registered in this tournament'; end if;
  insert into match_results(tournament_id,user_id,kills,placement,screenshot_path) values(p_tournament,p_user,p_kills,p_placement,p_path)
  on conflict(tournament_id,user_id) do update set kills=excluded.kills, placement=excluded.placement,
    screenshot_path=coalesce(excluded.screenshot_path,match_results.screenshot_path), status='pending', verified_by=null, verified_at=null
  where match_results.status<>'verified';
  get diagnostics n=row_count;
  if n=0 then raise exception 'Verified results cannot be edited'; end if;
end $$;

create function verify_result(p_result bigint,p_approve boolean) returns void language plpgsql security definer set search_path=public as $$
declare r match_results; pts int; ref uuid;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select * into r from match_results where id=p_result for update;
  if not found or r.status<>'pending' then raise exception 'Result already processed'; end if;
  if r.user_id=auth.uid() then raise exception 'You cannot verify your own result'; end if;
  update match_results set status=case when p_approve then 'verified' else 'rejected' end, verified_by=auth.uid(), verified_at=now() where id=p_result;
  if p_approve then
    pts:=r.kills+case r.placement when 1 then 10 when 2 then 7 when 3 then 5 else 0 end;
    insert into points_ledger(user_id,result_id,points,reason) values(r.user_id,r.id,pts,'verified result');
    update profiles set points=points+pts, xp=xp+pts*5 where id=r.user_id;
    update referrals set status='rewarded', rewarded_at=now() where referred_id=r.user_id and status='pending' returning referrer_id into ref;
    if ref is not null then perform grant_coins(ref,10,'referral_bonus','referral:'||r.user_id); end if;   -- 10 virtual coins
  end if;
end $$;

create function admin_adjust_points(p_user uuid,p_delta int,p_reason text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_delta=0 or abs(p_delta)>1000 then raise exception 'Change must be 1 to 1000 points'; end if;
  if length(trim(coalesce(p_reason,'')))<3 then raise exception 'Reason is required'; end if;
  if (select points from profiles where id=p_user)+p_delta<0 then raise exception 'Points cannot go below 0'; end if;
  insert into points_ledger(user_id,points,reason,created_by) values(p_user,p_delta,p_reason,auth.uid());
  update profiles set points=points+p_delta where id=p_user;
  perform audit('adjust_points','profiles',p_user::text,jsonb_build_object('delta',p_delta,'reason',p_reason));
end $$;
create function admin_set_banned(p_user uuid,p_banned boolean,p_reason text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_user=auth.uid() then raise exception 'You cannot ban yourself'; end if;
  update profiles set banned=p_banned, ban_reason=case when p_banned then p_reason end where id=p_user;
  perform audit(case when p_banned then 'ban' else 'unban' end,'profiles',p_user::text,jsonb_build_object('reason',p_reason));
end $$;
create function admin_set_role(p_user uuid,p_role app_role) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_user=auth.uid() then raise exception 'You cannot change your own role'; end if;
  update profiles set role=p_role where id=p_user;
  perform audit('set_role','profiles',p_user::text,jsonb_build_object('role',p_role));
end $$;
create function admin_resolve_dispute(p_id bigint,p_status text,p_note text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('resolved','rejected') then raise exception 'Invalid status'; end if;
  update disputes set status=p_status, admin_note=p_note, resolved_by=auth.uid(), resolved_at=now() where id=p_id and status='open';
  if not found then raise exception 'Dispute is not open'; end if;
end $$;
create function admin_award_prize(p_prize bigint,p_player_id text,p_amount numeric) returns void language plpgsql security definer set search_path=public as $$
declare pz prizes; u uuid; used numeric;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select * into pz from prizes where id=p_prize for update;
  if not found then raise exception 'Prize not found'; end if;
  select id into u from profiles where player_id=upper(trim(p_player_id));
  if u is null then raise exception 'Player not found'; end if;
  if not exists(select 1 from registrations where tournament_id=pz.tournament_id and user_id=u) then raise exception 'Player is not in this tournament'; end if;
  if p_amount<=0 then raise exception 'Amount must be above 0'; end if;
  select coalesce(sum(amount),0) into used from prize_awards where prize_id=p_prize and status<>'cancelled';
  if used+p_amount>pz.amount then raise exception 'Exceeds the sponsor-funded prize amount'; end if;
  insert into prize_awards(prize_id,user_id,amount) values(p_prize,u,p_amount);
end $$;
create function admin_mark_award(p_award bigint,p_status text,p_ref text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('paid','cancelled') then raise exception 'Invalid status'; end if;
  update prize_awards set status=p_status, reference=p_ref, paid_at=case when p_status='paid' then now() end, paid_by=auth.uid() where id=p_award and status='pending';
  if not found then raise exception 'Award is not pending'; end if;
end $$;
create function admin_verify_uid(p_user uuid,p_verified boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if p_verified and (select game_uid from profiles where id=p_user) is null then raise exception 'Player has no Game UID'; end if;
  update profiles set game_uid_verified=p_verified, uid_verify_requested_at=null where id=p_user;
  perform audit(case when p_verified then 'verify_uid' else 'unverify_uid' end,'profiles',p_user::text,null);
end $$;
create function admin_reports() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
   'players',(select count(*) from profiles),'banned',(select count(*) from profiles where banned),
   'tournaments',(select count(*) from tournaments),'registrations',(select count(*) from registrations),
   'results_pending',(select count(*) from match_results where status='pending'),'results_verified',(select count(*) from match_results where status='verified'),
   'disputes_open',(select count(*) from disputes where status='open'),
   'prize_funded',(select coalesce(sum(amount),0) from prizes),
   'prize_awarded',(select coalesce(sum(amount),0) from prize_awards where status<>'cancelled'),
   'prize_paid',(select coalesce(sum(amount),0) from prize_awards where status='paid'),
   'by_status',(select coalesce(jsonb_object_agg(status,c),'{}'::jsonb) from (select status,count(*) c from tournaments group by status) s));
end $$;

create function request_uid_verification() returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Please login first'; end if;
  update profiles set uid_verify_requested_at=now() where id=auth.uid() and game_uid is not null and not game_uid_verified;
  if not found then raise exception 'Add your Game UID first (or it is already verified)'; end if;
end $$;

create function recent_winners() returns table(username text, game text, mode text, kills int, won_at timestamptz)
language sql stable security definer set search_path=public as $$
  select p.username,t.game,t.mode,m.kills,m.verified_at from match_results m join profiles p on p.id=m.user_id join tournaments t on t.id=m.tournament_id
  where m.status='verified' and m.placement=1 and not p.banned order by m.verified_at desc limit 10 $$;

create function block_update() returns trigger language plpgsql as $$ begin raise exception 'This table is append-only'; end $$;
create trigger coin_ro before update on coin_ledger for each row execute function block_update();      -- wallet history cannot be edited
create trigger points_ro before update on points_ledger for each row execute function block_update();
create trigger audit_ro before update on audit_logs for each row execute function block_update();

create view tournaments_view as select t.*, (select count(*) from registrations r where r.tournament_id=t.id)::int as filled from tournaments t where t.status<>'cancelled';

-- ===== SECURITY: deny everything, then grant the minimum =====
alter table app_settings enable row level security; alter table profiles enable row level security; alter table coin_ledger enable row level security;
alter table tournaments enable row level security; alter table tournament_rooms enable row level security; alter table registrations enable row level security;
alter table match_results enable row level security; alter table points_ledger enable row level security; alter table referrals enable row level security;
alter table disputes enable row level security; alter table sponsors enable row level security; alter table prizes enable row level security;
alter table prize_awards enable row level security; alter table audit_logs enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on tournaments_view to anon, authenticated;
grant execute on function leaderboard_period(int), recent_winners() to anon, authenticated;
grant execute on function is_admin(), join_tournament(bigint), accept_terms(), verify_result(bigint,boolean), request_uid_verification() to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'admin\_%' loop
    execute format('grant execute on function %s to authenticated',f.sig);
  end loop; end $$;

grant select on profiles, coin_ledger, registrations, match_results, points_ledger, referrals, tournament_rooms, app_settings, audit_logs, disputes, sponsors, prizes, prize_awards to authenticated;
grant update(username,game_uid) on profiles to authenticated;          -- players can NOT edit role, points, xp, coins, ban, terms
grant select,insert,update,delete on tournaments, tournament_rooms, sponsors, prizes to authenticated;   -- admin-only through RLS
grant insert(user_id,tournament_id,kind,message) on disputes to authenticated;
grant usage,select on all sequences in schema public to authenticated;

create policy own_or_admin on profiles for select using (id=auth.uid() or is_admin());
create policy own_update on profiles for update using (id=auth.uid()) with check (id=auth.uid());
create policy cl_read on coin_ledger for select using (user_id=auth.uid() or is_admin());
create policy t_read on tournaments for select using (true);
create policy t_admin on tournaments for all using (is_admin()) with check (is_admin());
create policy room_read on tournament_rooms for select using (is_admin() or exists(
  select 1 from registrations r join tournaments t on t.id=r.tournament_id
  where r.tournament_id=tournament_rooms.tournament_id and r.user_id=auth.uid() and now()>=t.starts_at-interval '5 minutes'));
create policy room_admin on tournament_rooms for all using (is_admin()) with check (is_admin());
create policy reg_read on registrations for select using (user_id=auth.uid() or is_admin());
create policy res_read on match_results for select using (user_id=auth.uid() or is_admin());
create policy led_read on points_ledger for select using (user_id=auth.uid() or is_admin());
create policy ref_read on referrals for select using (referrer_id=auth.uid() or referred_id=auth.uid() or is_admin());
create policy set_read on app_settings for select using (is_admin());   -- no write policy: legal switches change only via SQL Editor by the owner
create policy al_read on audit_logs for select using (is_admin());
create policy d_read on disputes for select using (user_id=auth.uid() or is_admin());
create policy d_ins on disputes for insert with check (user_id=auth.uid());
create policy s_admin on sponsors for all using (is_admin()) with check (is_admin());
create policy pz_admin on prizes for all using (is_admin()) with check (is_admin());
create policy pa_read on prize_awards for select using (is_admin() or user_id=auth.uid());

insert into storage.buckets(id,name,public) values('result-screenshots','result-screenshots',false) on conflict do nothing;
create policy shots_admin on storage.objects for all using (bucket_id='result-screenshots' and is_admin()) with check (bucket_id='result-screenshots' and is_admin());
