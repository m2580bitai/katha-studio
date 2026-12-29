-- Katha Studio marketplace: seller listings, review queue, orders and purchases.
-- Every table has row-level security on. Payments are only ever written by the
-- Edge Functions, which use the service role.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.seller_payouts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  upi_id text not null check (upi_id ~ '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$'),
  updated_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  author text not null check (char_length(btrim(author)) between 2 and 80),
  description text not null check (char_length(btrim(description)) between 40 and 3000),
  genre text not null check (char_length(genre) between 2 and 40),
  language text not null check (char_length(language) between 2 and 40),
  age_rating text not null check (age_rating in ('all', '13', '16', '18')),
  page_count int not null check (page_count between 1 and 5000),
  price_inr int not null check (price_inr = 0 or price_inr between 10 and 10000),
  format text not null check (format in ('pdf', 'epub', 'cbz')),
  cover_path text not null,
  sample_paths text[] not null default '{}' check (coalesce(array_length(sample_paths, 1), 0) <= 4),
  file_path text not null,
  file_size bigint not null check (file_size between 1 and 52428800),
  rights_confirmed_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected', 'unlisted')),
  review_note text not null default '' check (char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  -- A seller can only point a listing at files in their own folder.
  check (file_path like owner::text || '/%' and file_path not like '%..%'),
  check (cover_path like owner::text || '/%' and cover_path not like '%..%')
);
create index listings_status_idx on public.listings (status, published_at desc);
create index listings_owner_idx on public.listings (owner);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer uuid not null references auth.users (id) on delete restrict,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  amount_inr int not null check (amount_inr > 0),
  status text not null default 'created' check (status in ('created', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table public.order_items (
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete restrict,
  seller uuid not null references auth.users (id) on delete restrict,
  title text not null,
  price_inr int not null check (price_inr > 0),
  file_path text not null,
  primary key (order_id, listing_id)
);

create table public.purchases (
  buyer uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete restrict,
  order_id uuid references public.orders (id),
  price_inr int not null check (price_inr >= 0),
  -- The exact file that was bought, so later edits never change a buyer's copy.
  file_path text not null,
  created_at timestamptz not null default now(),
  primary key (buyer, listing_id)
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create function public.has_bought(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.purchases where listing_id = p_id and buyer = auth.uid());
$$;

-- New accounts get a profile.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sellers can hide a book or send it (back) to review. Only an admin publishes.
create function public.guard_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p text;
begin
  foreach p in array new.sample_paths loop
    if p not like new.owner::text || '/%' or p like '%..%' then
      raise exception 'Sample pages must be in your own folder';
    end if;
  end loop;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.review_note := '';
    new.published_at := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.owner <> old.owner or new.id <> old.id then
    raise exception 'A listing cannot change owner';
  end if;
  new.created_at := old.created_at;
  new.updated_at := now();

  -- Set by review_listing() for the length of its own statement.
  if current_setting('katha.review', true) = 'on' then
    return new;
  end if;

  new.review_note := old.review_note;
  new.published_at := old.published_at;

  if new.status = 'unlisted' then
    return new;
  end if;
  if (new.title, new.author, new.description, new.genre, new.language, new.age_rating,
      new.page_count, new.format, new.cover_path, new.sample_paths, new.file_path)
     is distinct from
     (old.title, old.author, old.description, old.genre, old.language, old.age_rating,
      old.page_count, old.format, old.cover_path, old.sample_paths, old.file_path)
     or new.status is distinct from old.status then
    new.status := 'pending';
    new.review_note := '';
  end if;
  return new;
end $$;
create trigger guard_listing before insert or update on public.listings
  for each row execute function public.guard_listing();

create function public.review_listing(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can review listings';
  end if;
  perform set_config('katha.review', 'on', true);
  update public.listings
     set status = case when p_approve then 'published' else 'rejected' end,
         review_note = coalesce(p_note, ''),
         published_at = case when p_approve then coalesce(published_at, now()) else published_at end
   where id = p_id and status = 'pending';
  perform set_config('katha.review', 'off', true);
end $$;

-- Free books go straight to the reader's library.
create function public.claim_free(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.listings;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into l from public.listings where id = p_id and status = 'published' and price_inr = 0;
  if not found then
    raise exception 'This book is not free';
  end if;
  insert into public.purchases (buyer, listing_id, price_inr, file_path)
  values (auth.uid(), l.id, 0, l.file_path)
  on conflict do nothing;
end $$;

-- Called by the Edge Functions once Razorpay's signature has been checked.
-- Safe to run twice for the same payment.
create function public.fulfil_order(p_razorpay_order_id text, p_payment_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select * into o from public.orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then
    raise exception 'Unknown order';
  end if;
  if o.status = 'paid' then
    return;
  end if;
  update public.orders
     set status = 'paid', razorpay_payment_id = p_payment_id, paid_at = now()
   where id = o.id;
  insert into public.purchases (buyer, listing_id, order_id, price_inr, file_path)
  select o.buyer, i.listing_id, o.id, i.price_inr, i.file_path
    from public.order_items i where i.order_id = o.id
  on conflict do nothing;
end $$;

-- What a seller has earned, without showing who bought it.
create function public.my_sales() returns table (listing_id uuid, title text, copies bigint, gross_inr bigint)
language sql stable security definer set search_path = '' as $$
  select i.listing_id, max(l.title), count(*), sum(i.price_inr)::bigint
    from public.order_items i
    join public.orders o on o.id = i.order_id and o.status = 'paid'
    join public.listings l on l.id = i.listing_id
   where i.seller = auth.uid()
   group by i.listing_id;
$$;

-- Admin: total sales per seller with their UPI ID, to work out payouts.
create function public.sales_by_seller()
returns table (seller uuid, display_name text, upi_id text, copies bigint, gross_inr bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see all sales';
  end if;
  return query
    select i.seller, max(p.display_name), max(s.upi_id), count(*), sum(i.price_inr)::bigint
      from public.order_items i
      join public.orders o on o.id = i.order_id and o.status = 'paid'
      left join public.profiles p on p.id = i.seller
      left join public.seller_payouts s on s.user_id = i.seller
     group by i.seller;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_bought(uuid) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.review_listing(uuid, boolean, text) to authenticated;
grant execute on function public.claim_free(uuid) to authenticated;
grant execute on function public.my_sales() to authenticated;
grant execute on function public.sales_by_seller() to authenticated;
grant execute on function public.fulfil_order(text, text) to service_role;

alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.seller_payouts enable row level security;
alter table public.listings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.purchases enable row level security;

revoke all on public.profiles, public.admins, public.seller_payouts, public.listings,
  public.orders, public.order_items, public.purchases from anon, authenticated;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.seller_payouts to authenticated;
grant select on public.orders, public.order_items, public.purchases to authenticated;
grant all on public.profiles, public.admins, public.seller_payouts, public.listings,
  public.orders, public.order_items, public.purchases to service_role;

create policy "own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "own payout" on public.seller_payouts for select to authenticated using (user_id = auth.uid());
create policy "add own payout" on public.seller_payouts for insert to authenticated with check (user_id = auth.uid());
create policy "edit own payout" on public.seller_payouts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "see published, own, or as admin" on public.listings for select to anon, authenticated
  using (
    status = 'published' or owner = auth.uid() or public.is_admin()
    or public.has_bought(id)
  );
create policy "add own listing" on public.listings for insert to authenticated with check (owner = auth.uid());
create policy "edit own listing" on public.listings for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "delete own listing" on public.listings for delete to authenticated using (owner = auth.uid());

create policy "own orders" on public.orders for select to authenticated using (buyer = auth.uid());
create policy "own order items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.buyer = auth.uid()));
create policy "own purchases" on public.purchases for select to authenticated using (buyer = auth.uid());

-- Storage: covers are public; ebooks are private and open only to the seller,
-- the people who bought that exact file, and admins.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers', 'covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('ebooks', 'ebooks', false, 52428800, array['application/pdf', 'application/epub+zip', 'application/vnd.comicbook+zip']);

create function public.can_read_ebook(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_path, '/', 1) = auth.uid()::text
      or public.is_admin()
      or exists (select 1 from public.purchases where buyer = auth.uid() and file_path = p_path);
$$;
create function public.ebook_was_sold(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.purchases where file_path = p_path)
      or exists (select 1 from public.order_items where file_path = p_path);
$$;
revoke execute on function public.can_read_ebook(text), public.ebook_was_sold(text) from public, anon;
grant execute on function public.can_read_ebook(text), public.ebook_was_sold(text) to authenticated;

create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('covers', 'ebooks') and split_part(name, '/', 1) = auth.uid()::text);
create policy "read bought or own ebooks" on storage.objects for select to authenticated
  using (bucket_id = 'ebooks' and public.can_read_ebook(name));
create policy "see own covers" on storage.objects for select to authenticated
  using (bucket_id = 'covers' and split_part(name, '/', 1) = auth.uid()::text);
create policy "delete own unsold files" on storage.objects for delete to authenticated
  using (
    split_part(name, '/', 1) = auth.uid()::text
    and (bucket_id = 'covers' or (bucket_id = 'ebooks' and not public.ebook_was_sold(name)))
  );
