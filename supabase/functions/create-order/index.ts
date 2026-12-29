import { admin, cors, json, signedInUser } from "../_shared/http.ts";
import { priceOrder } from "../_shared/razorpay.js";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await signedInUser(req);
  if (!user) return json({ error: "Sign in to check out" }, 401);

  const { listingIds } = await req.json().catch(() => ({}));
  const db = admin();
  const ids = Array.isArray(listingIds) ? listingIds.slice(0, 21).map(String) : [];
  const [listings, owned] = await Promise.all([
    db.from("listings").select("id, owner, title, price_inr, status, file_path").in("id", ids),
    db.from("purchases").select("listing_id").eq("buyer", user.id),
  ]);
  if (listings.error || owned.error) return json({ error: "Could not load your cart" }, 500);

  let priced;
  try {
    priced = priceOrder(ids, listings.data, user.id, owned.data.map((p) => p.listing_id));
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }

  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) return json({ error: "Payments are not set up yet" }, 503);
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
    body: JSON.stringify({ amount: priced.amount * 100, currency: "INR" }),
  });
  if (!res.ok) {
    console.error("razorpay order failed", res.status, await res.text());
    return json({ error: "The payment service did not respond. Please try again." }, 502);
  }
  const rzp = await res.json();

  const order = await db
    .from("orders")
    .insert({ buyer: user.id, razorpay_order_id: rzp.id, amount_inr: priced.amount })
    .select("id")
    .single();
  if (order.error) return json({ error: "Could not save your order" }, 500);
  const items = await db.from("order_items").insert(priced.items.map((i) => ({ ...i, order_id: order.data.id })));
  if (items.error) return json({ error: "Could not save your order" }, 500);

  return json({ keyId, orderId: rzp.id, amount: priced.amount * 100 });
});
