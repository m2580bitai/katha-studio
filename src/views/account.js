import { html, rupees } from "../lib/html.js";
import { originals, indies } from "../catalog.js";
import { cart, saved, progress } from "../lib/local.js";
import { live, cloud, user } from "../lib/market.js";
import { page, card, coverSrc, empty, toast, busy } from "./parts.js";
import { downloadBook } from "./shop.js";

export async function myBooks() {
  const all = [...originals, ...(await indies())];
  const reading = Object.entries(progress.all()).filter(([, n]) => n > 0).map(([id]) => originals.find((p) => p.id === id)).filter(Boolean);
  const savedBooks = saved.all().map((id) => all.find((p) => p.id === id)).filter(Boolean);
  const bought = user() ? await cloud.purchases() : [];
  const nothing = !reading.length && !savedBooks.length && !bought.length;
  return {
    title: "My books",
    body: page("mine", html`<div class="wrap page"><h1>My books</h1>
      ${live && !user() ? html`<p class="note"><a href="#/account?next=/my-books">Sign in</a> to see books you’ve bought.</p>` : ""}
      ${bought.length ? html`<h2>Yours to download</h2><ul class="listings">${bought.map((p, i) => html`<li class="listing"><img src="${p.cover}" alt="" /><div class="listing-main"><h3>${p.title}</h3><p>by ${p.author}</p></div><button class="btn btn-main" type="button" data-get="${i}">Download</button></li>`)}</ul>` : ""}
      ${reading.length ? html`<h2>Keep reading</h2><div class="grid">${reading.map((p) => html`<article class="card"><a class="card-link" href="${p.read}/${progress.get(p.id)}"><span class="cover"><img src="${coverSrc(p, true)}" alt="" /></span><h3>${p.title}</h3></a><p class="card-by">Page ${progress.get(p.id) + 1} of ${p.page_count}</p></article>`)}</div>` : ""}
      ${savedBooks.length ? html`<h2>Saved</h2><div class="grid">${savedBooks.map(card)}</div>` : ""}
      ${nothing ? empty("Your shelf is empty", "Save a comic or start reading one, and it will wait for you here.", html`<a class="btn btn-main" href="#/shop">Browse the shop</a>`) : ""}</div>`),
    mount(root) {
      root.querySelectorAll("[data-get]").forEach((b) => b.addEventListener("click", () => busy(b, "Preparing…", () => downloadBook(bought[b.dataset.get]))));
    },
  };
}

export async function cartPage() {
  if (!live) return null;
  const all = await indies({ fresh: true });
  const items = cart.all().map((id) => all.find((p) => p.id === id && p.price_inr > 0)).filter(Boolean);
  cart.all().filter((id) => !items.some((p) => p.id === id)).forEach((id) => cart.remove(id));
  const total = items.reduce((n, p) => n + p.price_inr, 0);
  return {
    title: "Cart",
    body: page("cart", html`<div class="wrap page"><h1>Your cart</h1>${items.length ? html`<ul class="listings">${items.map((p) => html`<li class="listing"><img src="${p.cover}" alt="" /><div class="listing-main"><h3><a href="#/book/${p.id}">${p.title}</a></h3><p>by ${p.author}</p></div><strong>${rupees(p.price_inr)}</strong><button class="btn btn-quiet" type="button" data-drop="${p.id}">Remove</button></li>`)}</ul>
      <div class="total"><p>Total <strong>${rupees(total)}</strong></p>${user() ? html`<button class="btn btn-main" type="button" data-pay>Pay ${rupees(total)}</button>` : html`<a class="btn btn-main" href="#/account?next=/cart">Sign in to pay</a>`}</div>`
      : empty("Your cart is empty", "Paid comics you pick will show up here.", html`<a class="btn btn-main" href="#/shop">Browse the shop</a>`)}</div>`),
    mount(root, reload) {
      root.querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", () => (cart.remove(b.dataset.drop), reload())));
      root.querySelector("[data-pay]")?.addEventListener("click", (e) =>
        busy(e.target, "Opening payment…", async () => {
          if (await cloud.checkout(items.map((p) => p.id))) {
            cart.clear();
            toast("Paid. Your books are ready to download.");
            location.hash = "#/my-books";
          }
        }),
      );
    },
  };
}

export async function account(_id, params) {
  if (!live) return null;
  const next = params.get("next");
  if (user()) {
    if (next?.startsWith("/")) return { redirect: `#${next}` };
    const admin = await cloud.isAdmin();
    return {
      title: "Account",
      body: page("account", html`<div class="wrap page text-page"><h1>Your account</h1><p>Signed in as ${user().email}</p>
        <div class="row"><a class="btn" href="#/my-books">My books</a><a class="btn" href="#/dashboard">My listings</a>${admin ? html`<a class="btn" href="#/review">Review books</a>` : ""}<button class="btn btn-quiet" type="button" data-out>Sign out</button></div></div>`),
      mount: (root) => void root.querySelector("[data-out]").addEventListener("click", (e) => busy(e.target, "Signing out…", () => cloud.signOut())),
    };
  }
  return {
    title: "Sign in",
    body: page("account", html`<div class="wrap page text-page"><h1>Sign in</h1><p>Enter your email and we’ll send you a sign-in link. New here? The same link creates your account.</p>
      <form data-signin><label for="email">Email</label><div class="row"><input id="email" name="email" type="email" autocomplete="email" required /><button class="btn btn-main">Email me a link</button></div></form><p data-sent role="status"></p></div>`),
    mount(root) {
      root.querySelector("form[data-signin]").addEventListener("submit", (e) => {
        e.preventDefault();
        const email = e.target.elements.email.value.trim();
        busy(e.submitter, "Sending…", async () => {
          await cloud.signIn(email);
          if (next?.startsWith("/")) sessionStorage.setItem("katha.next", next);
          root.querySelector("[data-sent]").textContent = `Check ${email} for a link, and open it in this browser.`;
        });
      });
    },
  };
}
