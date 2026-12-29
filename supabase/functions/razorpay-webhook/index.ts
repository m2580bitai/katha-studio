import { admin, json } from "../_shared/http.ts";
import { validWebhook } from "../_shared/razorpay.js";

// Razorpay calls this for the "order.paid" event.
Deno.serve(async (req) => {
  const raw = await req.text();
  const ok = await validWebhook(raw, req.headers.get("x-razorpay-signature"), Deno.env.get("RAZORPAY_WEBHOOK_SECRET"));
  if (!ok) return json({ error: "bad signature" }, 400);
  const event = JSON.parse(raw);
  if (event.event !== "order.paid") return json({ ignored: true });
  const { error } = await admin().rpc("fulfil_order", {
    p_razorpay_order_id: event.payload.order.entity.id,
    p_payment_id: event.payload.payment.entity.id,
  });
  if (error) {
    console.error("fulfil_order", error);
    return json({ error: "not fulfilled" }, 500);
  }
  return json({ ok: true });
});
