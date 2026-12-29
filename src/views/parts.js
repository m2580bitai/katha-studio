import { html, asset, rupees } from "../lib/html.js";
import { cart, saved } from "../lib/local.js";
import { live, user } from "../lib/market.js";

const icon = {
  search: html`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>`,
  cart: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>`,
  shelf: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h4v15H4zM9.5 4h4v15h-4zM15 5.5l3.8-1 3.7 14-3.8 1zM2 21.5h20"/></svg>`,
};

export function header(active) {
  const link = (href, label, key) => html`<a href="${href}" ${active === key ? html`aria-current="page"` : ""}>${label}</a>`;
  const n = cart.all().length;
  return html`
    <a class="skip" href="#main" data-skip>Skip to content</a>
    <header class="site-head">
      <div class="wrap site-head-row">
        <a class="brand" href="#/"><img src="${asset("images/favicon.png")}" alt="" width="38" height="38" /><span>Katha Studio</span></a>
        <form class="head-search" role="search" data-search>
          <label class="sr" for="head-q">Search comics</label>
          <input id="head-q" name="q" type="search" placeholder="Search title, place or character" autocomplete="off" />
          <button aria-label="Search">${icon.search}</button>
        </form>
        <div class="head-tools">
          <a class="tool" href="#/my-books" ${active === "mine" ? html`aria-current="page"` : ""}>${icon.shelf}<span>My books</span></a>
          ${live ? html`<a class="tool" href="#/cart">${icon.cart}<span>Cart</span>${n ? html`<b class="count">${n}</b>` : ""}</a>
            <a class="tool tool-text" href="#/account">${user() ? "Account" : "Sign in"}</a>` : ""}
        </div>
      </div>
      <nav class="wrap site-nav" aria-label="Main">
        ${link("#/shop", "Shop", "shop")}
        ${link("#/shop?from=original", "Originals", "originals")}
        ${link("#/characters", "Characters", "characters")}
        ${link("#/reels", "Reels", "reels")}
        <a class="nav-sell" href="#/sell" ${active === "sell" ? html`aria-current="page"` : ""}>${live ? "Sell" : "Submit"}<span> your comic</span></a>
      </nav>
    </header>`;
}

export const footer = () => html`
  <footer class="site-foot">
    <div class="wrap foot-grid">
      <div>
        <p class="foot-brand">Katha Studio</p>
        <p>Original Indian characters and stories. Not affiliated with any existing comic house.</p>
      </div>
      <nav aria-label="Shop links"><h2>Shop</h2>
        <a href="#/shop">All comics</a>${live ? html`<a href="#/shop?price=free">Free to read</a>` : ""}<a href="#/characters">Characters</a><a href="#/reels">Reels</a></nav>
      <nav aria-label="Creator links"><h2>Creators</h2>
        <a href="#/sell">${live ? "Sell" : "Submit"} your comic</a>${live ? html`<a href="#/dashboard">My listings</a>` : ""}<a href="#/seller-rules">Creator rules</a></nav>
    </div>
  </footer>`;

export const page = (active, body) => html`${header(active)}<main id="main" tabindex="-1">${body}</main>${footer()}`;

/** Covers from sellers are full URLs; ours are files in public/. */
export const coverSrc = (p, small = false) =>
  p.kind === "original" ? asset(small ? p.cover.replace(/\.png$/, "-sm.png") : p.cover) : p.cover;

export const priceBox = (p) => html`<span class="price-box ${p.price_inr === 0 ? "is-free" : ""}">${p.issue ? html`<small>${p.issue.replace("Book ", "No. ")}</small>` : ""}${rupees(p.price_inr)}</span>`;

export const saveButton = (p) => html`<button class="save" type="button" data-save="${p.id}" aria-pressed="${saved.has(p.id) ? "true" : "false"}" aria-label="Save ${p.title}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4.5-6 4.5z"/></svg></button>`;

export const card = (p) => html`
  <article class="card">
    <a class="card-link" href="#/book/${p.id}">
      <span class="cover"><img src="${coverSrc(p, true)}" alt="" loading="lazy" width="480" height="720" />${priceBox(p)}</span>
      <h3>${p.title}</h3>
    </a>
    <p class="card-by">${p.author}</p>
    <p class="card-meta">${p.genreLabel || p.genre}</p>
    ${saveButton(p)}
  </article>`;

export const empty = (title, text, action) => html`<div class="empty"><h2>${title}</h2><p>${text}</p>${action || ""}</div>`;

export function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("on");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("on"), 4000);
}

/** Run an async action from a button: block double taps and show failures. */
export async function busy(button, label, fn) {
  const before = button.innerHTML;
  button.disabled = true;
  button.textContent = label;
  try {
    return await fn();
  } catch (e) {
    toast(e.message || "Something went wrong. Please try again.");
    return undefined;
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = before;
    }
  }
}
