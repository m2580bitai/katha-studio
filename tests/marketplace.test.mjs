// Runs the real migration in an in-process Postgres and checks who can do what.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const SELLER = "11111111-1111-4111-8111-111111111111";
const BUYER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const BOOK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FREE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
let db;

/** Run SQL as a signed-in user, as a visitor (null), or as the service role. */
async function as(who, sql, params = []) {
  return db.transaction(async (tx) => {
    const role = who === "service" ? "service_role" : who ? "authenticated" : "anon";
    await tx.query(`select set_config('request.jwt.sub', $1, true)`, [who && who !== "service" ? who : ""]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(sql, params)).rows;
  });
}

const addListing = (who, id, over = {}) => {
  const l = {
    id, title: "Test comic", author: "Asha", description: "A long enough description for a test comic listing.",
    genre: "Fantasy", language: "Hindi", age_rating: "all", page_count: 24, price_inr: 149, format: "pdf",
    cover_path: `${who}/${id}/c.webp`, file_path: `${who}/${id}/b.pdf`, file_size: 1000, rights_confirmed_at: new Date().toISOString(), ...over,
  };
  const keys = Object.keys(l);
  return as(who, `insert into listings (${keys}) values (${keys.map((_, i) => `$${i + 1}`)})`, Object.values(l));
};
const status = async (id) => (await db.query("select status from listings where id=$1", [id])).rows[0].status;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id serial primary key, bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage, public to anon, authenticated, service_role;
    grant all on storage.objects to anon, authenticated, service_role;
    grant usage on all sequences in schema storage to authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  await db.exec(fs.readFileSync(new URL("../supabase/migrations/0001_marketplace.sql", import.meta.url), "utf8"));
  await db.query("insert into auth.users values ($1),($2),($3)", [SELLER, BUYER, ADMIN]);
  await db.query("insert into admins values ($1)", [ADMIN]);
});

test("a new book waits for review and visitors cannot see it", async () => {
  await addListing(SELLER, BOOK, { status: "published" });
  assert.equal(await status(BOOK), "pending");
  assert.equal((await as(null, "select id from listings")).length, 0);
  assert.equal((await as(BUYER, "select id from listings")).length, 0);
  assert.equal((await as(SELLER, "select id from listings")).length, 1);
});

test("only an admin can publish", async () => {
  await as(SELLER, "update listings set status='published' where id=$1", [BOOK]);
  assert.equal(await status(BOOK), "pending");
  await assert.rejects(as(SELLER, "select review_listing($1, true)", [BOOK]), /Only an admin/);
  await assert.rejects(as(null, "select review_listing($1, true)", [BOOK]), /permission denied/);
  await as(ADMIN, "select review_listing($1, true)", [BOOK]);
  assert.equal(await status(BOOK), "published");
  assert.equal((await as(null, "select id from listings")).length, 1);
});

test("a price change stays live, but new content goes back to review", async () => {
  await as(SELLER, "update listings set price_inr=199 where id=$1", [BOOK]);
  assert.equal(await status(BOOK), "published");
  await as(SELLER, "update listings set title='Changed title' where id=$1", [BOOK]);
  assert.equal(await status(BOOK), "pending");
  await as(ADMIN, "select review_listing($1, true)", [BOOK]);
});

test("nobody can edit, delete or list a book as someone else", async () => {
  await as(BUYER, "update listings set price_inr=10 where id=$1", [BOOK]);
  await as(BUYER, "delete from listings where id=$1", [BOOK]);
  assert.equal((await db.query("select price_inr from listings where id=$1", [BOOK])).rows[0].price_inr, 199);
  await assert.rejects(addListing(BUYER, FREE, { owner: SELLER }), /row-level security|check/);
  await assert.rejects(addListing(BUYER, FREE, { file_path: `${SELLER}/${BOOK}/b.pdf` }), /check constraint/);
  await assert.rejects(addListing(BUYER, FREE, { sample_paths: [`${SELLER}/x.webp`] }), /own folder/);
  await assert.rejects(addListing(SELLER, FREE, { price_inr: 5 }), /check constraint/);
});

test("buyers cannot grant themselves a paid book", async () => {
  await assert.rejects(as(BUYER, "select claim_free($1)", [BOOK]), /not free/);
  await assert.rejects(as(BUYER, "insert into purchases values ($1,$2,null,0,'x')", [BUYER, BOOK]), /permission denied/);
  await assert.rejects(as(BUYER, "select fulfil_order('order_1','pay_1')"), /permission denied/);
  await assert.rejects(as(BUYER, "insert into admins values ($1)", [BUYER]), /permission denied/);
});

test("the ebook opens only for the seller, an admin and paid buyers", async () => {
  const path = `${SELLER}/${BOOK}/b.pdf`;
  await as(SELLER, "insert into storage.objects (bucket_id,name) values ('ebooks',$1)", [path]);
  await assert.rejects(as(BUYER, "insert into storage.objects (bucket_id,name) values ('ebooks',$1)", [path]), /row-level security/);
  const canSee = async (who) => (await as(who, "select name from storage.objects where bucket_id='ebooks'")).length === 1;
  assert.deepEqual([await canSee(SELLER), await canSee(ADMIN), await canSee(BUYER), await canSee(null)], [true, true, false, false]);

  const [o] = await as("service", "insert into orders (buyer,razorpay_order_id,amount_inr) values ($1,'order_1',199) returning id", [BUYER]);
  await as("service", "insert into order_items values ($1,$2,$3,'T',199,$4)", [o.id, BOOK, SELLER, path]);
  assert.equal(await canSee(BUYER), false, "an unpaid order must not unlock the file");
  await as("service", "select fulfil_order('order_1','pay_1')");
  await as("service", "select fulfil_order('order_1','pay_1')");
  assert.equal(await canSee(BUYER), true);
  assert.equal((await as(BUYER, "select * from purchases")).length, 1);
  assert.equal((await as(SELLER, "select * from orders")).length, 0, "sellers must not see who bought");
});

test("sold books cannot be deleted, and sales are private to each seller", async () => {
  await assert.rejects(as(SELLER, "delete from listings where id=$1", [BOOK]), /foreign key/);
  await as(SELLER, "delete from storage.objects where bucket_id='ebooks'");
  assert.equal((await as(BUYER, "select name from storage.objects")).length, 1);
  assert.deepEqual((await as(SELLER, "select copies::int, gross_inr::int from my_sales()"))[0], { copies: 1, gross_inr: 199 });
  assert.equal((await as(BUYER, "select * from my_sales()")).length, 0);
  await assert.rejects(as(SELLER, "select * from sales_by_seller()"), /Only an admin/);
  await as(SELLER, "insert into seller_payouts (user_id,upi_id) values ($1,'asha@upi')", [SELLER]);
  assert.equal((await as(BUYER, "select * from seller_payouts")).length, 0);
  assert.equal((await as(ADMIN, "select upi_id from sales_by_seller()"))[0].upi_id, "asha@upi");
});

test("a hidden book leaves the shop but buyers keep it", async () => {
  await as(SELLER, "update listings set status='unlisted' where id=$1", [BOOK]);
  assert.equal((await as(null, "select id from listings")).length, 0);
  assert.equal((await as(BUYER, "select id from listings")).length, 1);
});

test("free books can be claimed once published", async () => {
  await addListing(SELLER, FREE, { price_inr: 0 });
  await assert.rejects(as(BUYER, "select claim_free($1)", [FREE]), /not free/);
  await as(ADMIN, "select review_listing($1, true)", [FREE]);
  await as(BUYER, "select claim_free($1)", [FREE]);
  assert.equal((await as(BUYER, "select * from purchases")).length, 2);
});
