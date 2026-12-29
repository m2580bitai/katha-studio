import { html } from "./lib/html.js";
import { saved } from "./lib/local.js";
import { initMarket, user } from "./lib/market.js";
import { page, empty, toast } from "./views/parts.js";
import * as shop from "./views/shop.js";
import * as read from "./views/read.js";
import * as sell from "./views/sell.js";
import * as account from "./views/account.js";

const root = document.getElementById("app");
const routes = {
  "": shop.home, shop: shop.shop, book: shop.book, characters: shop.charactersPage,
  read: read.readComic, watch: read.watch, reels: read.reels,
  books: (id, params, rest) => (id ? read.readNovel(id, params, rest) : { redirect: "#/book/night-ledger" }),
  library: () => ({ redirect: "#/shop" }), // the old address of the comics page
  sell: (action, params, rest) => (["new", "edit"].includes(action) ? sell.listingForm(action, params, rest) : sell.sell()),
  "seller-rules": sell.rules, dashboard: sell.dashboard, review: sell.review,
  "my-books": account.myBooks, cart: account.cartPage, account: account.account,
};

const notFound = {
  title: "Page not found",
  body: page("", html`<div class="wrap page">${empty("That page wandered off", "The link may be old, or the book may no longer be on sale.", html`<a class="btn btn-main" href="#/shop">Browse the shop</a>`)}</div>`),
};
const failed = (retry) => ({
  title: "Something went wrong",
  body: page("", html`<div class="wrap page">${empty("This page didn’t load", "Check your connection and try again.", html`<button class="btn btn-main" type="button" data-retry>Try again</button>`)}</div>`),
  mount: (r) => void r.querySelector("[data-retry]").addEventListener("click", retry),
});

let cleanUp = null;
let turn = 0;
let lastRoute = null;

async function show() {
  const mine = ++turn;
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const [name = "", id, ...rest] = path.split("/").map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  let view;
  try {
    const route = Object.hasOwn(routes, name) ? routes[name] : null;
    view = (route && (await route(id, new URLSearchParams(query), rest))) || notFound;
  } catch (e) {
    console.error(e);
    view = failed(show);
  }
  if (mine !== turn) return;
  if (view.redirect) return void location.replace(view.redirect);
  cleanUp?.();
  const focusStep = document.activeElement?.dataset?.step;
  root.innerHTML = view.body;
  cleanUp = view.mount?.(root, show) || null;
  document.title = `${view.title} | Katha Studio`;
  const key = `${name}/${id || ""}`;
  if (key !== lastRoute) {
    scrollTo(0, 0);
    if (lastRoute !== null) root.querySelector("main")?.focus({ preventScroll: true });
  } else if (view.keepScroll) {
    root.querySelector("main").scrollIntoView({ block: "start" });
    root.querySelector(`[data-step="${focusStep}"]:not([disabled])`)?.focus({ preventScroll: true });
  }
  lastRoute = key;
}

root.addEventListener("click", (e) => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const on = saved.toggle(save.dataset.save);
    root.querySelectorAll(`[data-save="${CSS.escape(save.dataset.save)}"]`).forEach((b) => b.setAttribute("aria-pressed", String(on)));
    toast(on ? "Saved to My books" : "Removed from My books");
  }
  if (e.target.closest("[data-skip]")) {
    e.preventDefault();
    root.querySelector("main").focus();
  }
});
root.addEventListener("submit", (e) => {
  if (!e.target.matches("[data-search]")) return;
  e.preventDefault();
  const q = e.target.elements.q.value.trim();
  location.hash = q ? `#/shop?q=${encodeURIComponent(q)}` : "#/shop";
});

addEventListener("hashchange", show);

// Not a top-level await: cloud.js imports modules from this bundle, so waiting
// for it here would deadlock.
async function start() {
  await initMarket(show).catch((e) => console.error("Marketplace unavailable", e));
  const next = user() && sessionStorage.getItem("katha.next");
  if (next) {
    sessionStorage.removeItem("katha.next");
    history.replaceState(null, "", `#${next}`);
  }
  show();
}
start();
