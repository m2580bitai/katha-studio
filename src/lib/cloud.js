// The live marketplace, backed by Supabase. Loaded only when it is configured.
import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import { config } from "../config.js";
import { MIME } from "./listing.js";

// PKCE keeps the sign-in code in the query string, away from our #/ routes.
const db = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { flowType: "pkce" } });

let user = null;
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
const coverUrl = (path) => db.storage.from("covers").getPublicUrl(path).data.publicUrl;
const view = (r) => ({ ...r, kind: "indie", cover: coverUrl(r.cover_path), samples: r.sample_paths.map(coverUrl) });

async function call(name, body) {
  const { data, error } = await db.functions.invoke(name, { body });
  if (error instanceof FunctionsHttpError) {
    const detail = await error.context.json().catch(() => ({}));
    throw new Error(detail.error || "Something went wrong. Please try again.");
  }
  if (error) throw new Error("Could not reach the store. Check your connection and try again.");
  return data;
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("The payment window could not load. Check your connection and try again."));
    document.head.append(s);
  });
}

export const cloud = {
  async init(onChange) {
    const { data } = await db.auth.getSession();
    user = data.session?.user || null;
    db.auth.onAuthStateChange((_event, session) => {
      const next = session?.user || null;
      const changed = next?.id !== user?.id;
      user = next;
      if (changed) setTimeout(onChange, 0);
    });
    const url = new URL(location.href);
    if (url.searchParams.has("code")) {
      url.searchParams.delete("code");
      history.replaceState(null, "", url);
    }
  },
  user: () => user,
  async signIn(email) {
    must(await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
  },
  signOut: () => db.auth.signOut(),
  isAdmin: async () => (user ? must(await db.rpc("is_admin")) : false),

  async published() {
    return must(
      await db.from("listings").select("*").eq("status", "published").order("published_at", { ascending: false }).limit(500),
    ).map(view);
  },
  async get(id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const row = must(await db.from("listings").select("*").eq("id", id).maybeSingle());
    return row && view(row);
  },
  async mine() {
    return must(await db.from("listings").select("*").eq("owner", user.id).order("created_at", { ascending: false })).map(view);
  },

  async save(id, data, { cover, ebook, samples, format }) {
    const isNew = !id;
    id ||= crypto.randomUUID();
    const folder = `${user.id}/${id}/${Date.now()}`;
    const uploaded = [];
    const put = async (bucket, path, file, contentType) => {
      must(await db.storage.from(bucket).upload(path, file, { contentType }));
      uploaded.push([bucket, path]);
      return path;
    };
    const ext = (f) => (f.type === "image/webp" ? "webp" : "jpg");
    const { rights, ...fields } = data;
    try {
      if (cover) fields.cover_path = await put("covers", `${folder}-cover.${ext(cover)}`, cover, cover.type);
      if (samples?.length)
        fields.sample_paths = await Promise.all(
          samples.map((s, i) => put("covers", `${folder}-sample${i + 1}.${ext(s)}`, s, s.type)),
        );
      if (ebook) {
        fields.file_path = await put("ebooks", `${folder}-book.${format}`, ebook, MIME[format]);
        fields.file_size = ebook.size;
        fields.format = format;
      }
      fields.rights_confirmed_at = new Date().toISOString();
      if (isNew) must(await db.from("listings").insert({ id, ...fields }));
      else must(await db.from("listings").update({ ...fields, status: "pending" }).eq("id", id));
      return id;
    } catch (e) {
      for (const [bucket, path] of uploaded) await db.storage.from(bucket).remove([path]);
      throw e;
    }
  },
  hide: async (id) => must(await db.from("listings").update({ status: "unlisted" }).eq("id", id)),
  resubmit: async (id) => must(await db.from("listings").update({ status: "pending" }).eq("id", id)),
  async remove(id) {
    const l = await this.get(id);
    const { error } = await db.from("listings").delete().eq("id", id);
    if (error) {
      throw new Error(
        error.code === "23503" ? "Readers already have this book, so it can’t be deleted. You can hide it instead." : error.message,
      );
    }
    await db.storage.from("covers").remove([l.cover_path, ...l.sample_paths]);
    await db.storage.from("ebooks").remove([l.file_path]);
  },

  async purchases() {
    const rows = must(
      await db.from("purchases").select("price_inr, file_path, created_at, listings(*)").order("created_at", { ascending: false }),
    );
    return rows.map((p) => ({ ...view(p.listings), bought_path: p.file_path }));
  },
  claimFree: async (id) => must(await db.rpc("claim_free", { p_id: id })),
  async download(listing) {
    const path = listing.bought_path || listing.file_path;
    const name = `${listing.title.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}.${path.split(".").pop()}`;
    return must(await db.storage.from("ebooks").createSignedUrl(path, 300, { download: name })).signedUrl;
  },

  /** Resolves true once paid, false if the buyer closed the payment window. */
  async checkout(ids) {
    const [order] = await Promise.all([call("create-order", { listingIds: ids }), loadRazorpay()]);
    return new Promise((resolve, reject) => {
      new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: "INR",
        name: "Katha Studio",
        description: ids.length === 1 ? "1 ebook" : `${ids.length} ebooks`,
        prefill: { email: user.email },
        theme: { color: "#d92b1c" },
        modal: { ondismiss: () => resolve(false) },
        handler: (r) =>
          call("verify-payment", {
            orderId: r.razorpay_order_id,
            paymentId: r.razorpay_payment_id,
            signature: r.razorpay_signature,
          }).then(() => resolve(true), reject),
      }).open();
    });
  },

  sales: async () => must(await db.rpc("my_sales")),
  payout: async () => must(await db.from("seller_payouts").select("upi_id").eq("user_id", user.id).maybeSingle())?.upi_id || "",
  savePayout: async (upi_id) =>
    must(await db.from("seller_payouts").upsert({ user_id: user.id, upi_id, updated_at: new Date().toISOString() })),

  pending: async () =>
    must(await db.from("listings").select("*").eq("status", "pending").order("updated_at")).map(view),
  review: async (id, approve, note) =>
    must(await db.rpc("review_listing", { p_id: id, p_approve: approve, p_note: note })),
  salesBySeller: async () => must(await db.rpc("sales_by_seller")),
};
