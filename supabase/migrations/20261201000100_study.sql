create schema if not exists shift_private;
revoke all on schema shift_private from public;
create table shift_private.owner (singleton boolean primary key default true check(singleton), email text not null unique);
create function shift_private.guard_signup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists (select 1 from shift_private.owner where lower(email)=lower(new.email)) then raise exception 'Registration is closed'; end if;
 return new;
end $$;
revoke all on function shift_private.guard_signup() from public;
create trigger shift_owner_registration before insert on auth.users for each row execute function shift_private.guard_signup();
create function public.shift_is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join shift_private.owner o on lower(o.email)=lower(u.email) where u.id=auth.uid() and u.email_confirmed_at is not null)
$$;
revoke all on function public.shift_is_owner() from public;
grant execute on function public.shift_is_owner() to authenticated;
create table public.study_documents(user_id uuid not null references auth.users(id) on delete cascade, key text not null check(length(key) between 1 and 160), value jsonb not null, version uuid not null, updated_at timestamptz not null default now(), primary key(user_id,key));
alter table public.study_documents enable row level security;
create policy owner_access on public.study_documents for all to authenticated using (user_id=(select auth.uid()) and (select public.shift_is_owner())) with check(user_id=(select auth.uid()) and (select public.shift_is_owner()));
grant select,insert,update on public.study_documents to authenticated;
create table public.curriculum_phrases(id text primary key,en text not null unique,es text not null unique,category text not null,difficulty smallint check(difficulty between 1 and 3));
alter table public.curriculum_phrases enable row level security;
create policy curriculum_read on public.curriculum_phrases for select to authenticated using ((select public.shift_is_owner()));
grant select on public.curriculum_phrases to authenticated;
create table shift_private.ai_events(id bigint generated always as identity primary key, user_id uuid not null references auth.users(id), at timestamptz not null default now(), kind text not null, status text not null default 'requested');
create index ai_events_user_time on shift_private.ai_events(user_id,at);
create table shift_private.ai_cache(user_id uuid references auth.users(id), digest text, payload jsonb not null, primary key(user_id,digest));
create function public.shift_ai_reserve(p_digest text,p_kind text,p_limit int) returns jsonb language plpgsql security definer set search_path='' as $$
declare hit jsonb; n bigint; cap integer;
begin
 if not public.shift_is_owner() then raise exception 'Forbidden'; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 select payload into hit from shift_private.ai_cache where user_id=auth.uid() and digest=p_digest;
 if found then return jsonb_build_object('cached',hit); end if;
 select least(greatest(coalesce((value#>>'{}')::int,25),0),p_limit,100) into cap from public.study_documents where user_id=auth.uid() and key='aiLimit';
 if (select count(*) from shift_private.ai_events where user_id=auth.uid() and at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=coalesce(cap,least(p_limit,25)) or (select count(*) from shift_private.ai_events where user_id=auth.uid() and at>now()-interval '1 minute')>=5 then return '{"limited":true}'; end if;
 insert into shift_private.ai_events(user_id,kind) values(auth.uid(),p_kind) returning id into n;
 return jsonb_build_object('event',n);
end $$;
create function public.shift_ai_finish(p_event bigint,p_digest text,p_status text,p_payload jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.shift_is_owner() then raise exception 'Forbidden'; end if;
 update shift_private.ai_events set status=p_status where id=p_event and user_id=auth.uid() and status='requested';
 if found and p_status='ok' then insert into shift_private.ai_cache values(auth.uid(),p_digest,p_payload) on conflict do nothing; end if;
end $$;
create function public.shift_ai_usage() returns jsonb language sql stable security definer set search_path='' as $$
select case when public.shift_is_owner() then jsonb_build_object('today',count(*) filter(where at>=date_trunc('day',now())), 'month',count(*) filter(where at>=date_trunc('month',now())),'quotaErrors',count(*) filter(where status='quota'),'cached',(select count(*) from shift_private.ai_cache where user_id=auth.uid())) else '{}'::jsonb end from shift_private.ai_events where user_id=auth.uid()
$$;
revoke all on function public.shift_ai_reserve(text,text,int),public.shift_ai_finish(bigint,text,text,jsonb),public.shift_ai_usage() from public;
grant execute on function public.shift_ai_reserve(text,text,int),public.shift_ai_finish(bigint,text,text,jsonb),public.shift_ai_usage() to authenticated;
