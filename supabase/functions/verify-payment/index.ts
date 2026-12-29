import { admin, cors, json, signedInUser } from "../_shared/http.ts";
import { validPayment } from "../_shared/razorpay.js";

// Runs right after checkout so the buyer sees the book at once.
// The webhook does the same job if the browser closes too early.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await signedInUser(req))) return json({ error: "Sign in again to finish" }, 401);
  const body = await req.json().catch(() => ({}));
  if (!(await validPayment(body, Deno.env.get("RAZORPAY_KEY_SECRET")))) {
    return json({ error: "This payment could not be confirmed" }, 400);
  }
  const { error } = await admin().rpc("fulfil_order", {
    p_razorpay_order_id: body.orderId,
    p_payment_id: body.paymentId,
  });
  if (error) {
    console.error("fulfil_order", error);
    return json({ error: "Payment received, but the book is not ready yet" }, 500);
  }
  return json({ ok: true });
});
