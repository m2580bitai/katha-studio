import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import { html } from "../src/lib/html.js";
import { checkListing, ebookFormat } from "../src/lib/listing.js";
import { priceOrder, validPayment, validWebhook } from "../supabase/functions/_shared/razorpay.js";
import { comics, characters } from "../src/comics.js";
import { proseBooks } from "../src/books.js";
import { creatorComics } from "../src/creators.js";

const sign = (secret, text) => createHmac("sha256", secret).update(text).digest("hex");
const pdf = () => new File(["%PDF-1.7 test"], "a.pdf", { type: "application/pdf" });
const good = { title: "My comic", author: "Asha", description: "x".repeat(50), genre: "Comedy", language: "Hindi", age_rating: "all", page_count: 10, price_inr: 99, rights: true };

test("seller text is escaped", () => {
  assert.equal(String(html`<p title="${'"><img src=x onerror=1>'}">${["<b>"]}</p>`), '<p title="&quot;&gt;&lt;img src=x onerror=1&gt;">&lt;b&gt;</p>');
});

test("payment signatures", async () => {
  const p = { orderId: "order_1", paymentId: "pay_1", signature: sign("k", "order_1|pay_1") };
  assert.equal(await validPayment(p, "k"), true);
  assert.equal(await validPayment({ ...p, orderId: "order_2" }, "k"), false);
  assert.equal(await validPayment({ ...p, signature: undefined }, "k"), false);
  assert.equal(await validPayment(p, undefined), false);
  assert.equal(await validWebhook('{"a":1}', sign("w", '{"a":1}'), "w"), true);
  assert.equal(await validWebhook('{"a":2}', sign("w", '{"a":1}'), "w"), false);
});

test("orders use database prices", () => {
  const rows = [
    { id: "1", owner: "s", title: "A", price_inr: 100, status: "published", file_path: "s/1" },
    { id: "2", owner: "s", title: "B", price_inr: 50, status: "published", file_path: "s/2" },
    { id: "3", owner: "s", title: "C", price_inr: 50, status: "pending", file_path: "s/3" },
  ];
  assert.equal(priceOrder(["1", "2", "2"], rows, "b", []).amount, 150);
  assert.throws(() => priceOrder(["3"], rows, "b", []), /no longer for sale/);
  assert.throws(() => priceOrder(["1"], rows, "s", []), /your own/);
  assert.throws(() => priceOrder(["1"], rows, "b", ["1"]), /already own/);
  assert.throws(() => priceOrder([], rows, "b", []));
});

test("listing form rules", async () => {
  const cover = new File(["x"], "c.png", { type: "image/png" });
  assert.equal((await checkListing(good, { cover, ebook: pdf() })).ok, true);
  assert.equal((await checkListing({ ...good, price_inr: 0 }, { cover, ebook: pdf() })).ok, true);
  for (const bad of [{ price_inr: 5 }, { price_inr: 10.5 }, { title: "" }, { rights: false }, { genre: "Nope" }, { page_count: 0 }])
    assert.deepEqual(Object.keys((await checkListing({ ...good, ...bad }, { cover, ebook: pdf() })).errors), Object.keys(bad));
  assert.deepEqual(Object.keys((await checkListing(good, {})).errors), ["cover", "ebook"]);
  assert.equal(await ebookFormat(new File(["MZ not a book"], "virus.pdf")), null);
  assert.equal(await ebookFormat(new File(["PK\x03\x04 rest"], "a.zip")), null);
  assert.equal(await ebookFormat(new File(["PK\x03\x04 rest"], "a.cbz")), "cbz");
});

test("every picture, PDF and video the store points to exists", () => {
  const pub = (p) => new URL(`../public/${p.replace(/^\//, "").replace(/\.png$/, ".webp")}`, import.meta.url);
  const paths = [
    ...comics.flatMap((c) => [c.cover, c.cover.replace(".png", "-sm.png"), c.pdf, `videos/${c.id}.mp4`, ...c.pages.map((p) => p.image)]),
    ...proseBooks.flatMap((b) => [b.pdf, ...b.achPages.map((p) => p.image)]),
    ...characters.map((c) => c.portrait),
    ...creatorComics.flatMap((c) => [c.cover, c.pdf]),
  ];
  assert.deepEqual([...new Set(paths)].filter((p) => !fs.existsSync(pub(p))), []);
});
