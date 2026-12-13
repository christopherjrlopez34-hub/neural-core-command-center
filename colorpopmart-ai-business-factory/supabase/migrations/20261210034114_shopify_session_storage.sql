create table if not exists public."Session" (
  "id" text primary key,
  "shop" text not null,
  "state" text not null,
  "isOnline" boolean not null default false,
  "scope" text,
  "expires" timestamptz,
  "accessToken" text not null,
  "userId" bigint,
  "firstName" text,
  "lastName" text,
  "email" text,
  "accountOwner" boolean not null default false,
  "locale" text,
  "collaborator" boolean default false,
  "emailVerified" boolean default false,
  "refreshToken" text,
  "refreshTokenExpires" timestamptz
);

create index if not exists "Session_shop_idx" on public."Session" ("shop");
create index if not exists "Session_expires_idx" on public."Session" ("expires");

alter table public."Session" enable row level security;
revoke all on table public."Session" from anon, authenticated;
