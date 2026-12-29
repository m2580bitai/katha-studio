// Signature checks and price rules shared by the payment functions.
// Plain JS with Web Crypto so Node can test it too.

export async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function validPayment({ orderId, paymentId, signature }, secret) {
  if (!orderId || !paymentId || !secret) return false;
  return sameText(await hmacHex(secret, `${orderId}|${paymentId}`), signature);
}

export async function validWebhook(rawBody, signature, secret) {
  if (!secret) return false;
  return sameText(await hmacHex(secret, rawBody), signature);
}

/** Prices always come from the database rows, never from the browser. */
export function priceOrder(requestedIds, listings, buyer, ownedIds) {
  const ids = Array.isArray(requestedIds) ? [...new Set(requestedIds)] : [];
  if (!ids.length || ids.length > 20) throw new Error("Choose between 1 and 20 books");
  const items = ids.map((id) => {
    const l = listings.find((x) => x.id === id && x.status === "published");
    if (!l) throw new Error("A book in your cart is no longer for sale");
    if (l.price_inr <= 0) throw new Error(`"${l.title}" is free, so it does not need checkout`);
    if (l.owner === buyer) throw new Error(`"${l.title}" is your own book`);
    if (ownedIds.includes(id)) throw new Error(`You already own "${l.title}"`);
    return { listing_id: l.id, seller: l.owner, title: l.title, price_inr: l.price_inr, file_path: l.file_path };
  });
  return { items, amount: items.reduce((sum, i) => sum + i.price_inr, 0) };
}
