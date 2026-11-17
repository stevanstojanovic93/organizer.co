-- Extensions and shared utilities.
-- On Supabase, extensions live in the `extensions` schema.

create schema if not exists extensions;

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pg_jsonschema with schema extensions;

-- Private schema for internal helpers that must never be exposed through the API.
create schema if not exists private;
revoke all on schema private from public;

-- Time-ordered, non-guessable UUID v7 (RFC 9562).
create or replace function public.uuid_generate_v7()
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  ts_bytes bytea;
  bytes bytea;
begin
  ts_bytes := substring(int8send(floor(extract(epoch from clock_timestamp()) * 1000)::bigint) from 3);
  bytes := ts_bytes || extensions.gen_random_bytes(10);
  -- version 7
  bytes := set_byte(bytes, 6, (b'0111' || get_byte(bytes, 6)::bit(4))::bit(8)::int);
  -- variant 10xx
  bytes := set_byte(bytes, 8, (b'10' || get_byte(bytes, 8)::bit(6))::bit(8)::int);
  return encode(bytes, 'hex')::uuid;
end;
$$;

-- Keeps updated_at current on every update.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Enums shared across the schema.
create type public.org_role as enum ('owner', 'admin', 'moderator', 'member', 'guest');
create type public.member_status as enum ('pending', 'active', 'suspended');
create type public.tribe_role as enum ('leader', 'moderator', 'member');
create type public.tribe_member_status as enum ('requested', 'active', 'declined', 'banned');
create type public.join_policy as enum ('open', 'approval', 'invite');
create type public.activity_visibility as enum ('organization', 'tribe', 'invite');
create type public.schedule_kind as enum ('fixed', 'flexible', 'open');
create type public.activity_status as enum ('draft', 'published', 'confirmed', 'full', 'cancelled', 'completed');
create type public.participation_status as enum ('requested', 'going', 'waitlisted', 'declined', 'left');
create type public.activity_host_role as enum ('host', 'co_host');
create type public.approval_status as enum ('pending', 'approved', 'rejected');
create type public.conversation_kind as enum ('tribe', 'activity');
create type public.report_status as enum ('open', 'actioned', 'dismissed');
create type public.theme_preference as enum ('system', 'light', 'dark');
create type public.record_status as enum ('active', 'pending', 'archived');
