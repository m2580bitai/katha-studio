import { html, asset, rupees } from "../lib/html.js";
import { originals, indies, search } from "../catalog.js";
import { characters } from "../comics.js";
import { GENRES, LANGUAGES, AGE_RATINGS } from "../lib/listing.js";
import { cart, progress } from "../lib/local.js";
import { live, cloud, user } from "../lib/market.js";
import { device } from "../lib/device.js";
import { page, card, coverSrc, priceBox, saveButton, empty, toast, busy } from "./parts.js";

export async function home() {
  const others = await indies();
  const comics = originals.filter((p) => p.type === "Comic");
  const novel = originals.find((p) => p.type !== "Comic");
  const fan = ["night-mail", "solar-goat", "golden-auto", "walking-ghazals", "monsoon-meera"].map((id) => comics.find((c) => c.id === id));
  const genres = [...new Set([...originals, ...others].map((p) => p.genre))].sort();
  return {
    title: "Indian comics and ebooks",
    body: page("home", html`
      <section class="hero"><div class="wrap hero-row">
        <div class="hero-copy">
          <h1>A comic shop for Indian stories.</h1>
          <p>Read ${originals.length} Katha Studio originals free: a girl who argues with the monsoon, a ghost train in Howrah, an auto that flies over Delhi.</p>
          <div class="row"><a class="btn btn-main" href="#/shop">Browse the shop</a><a class="btn" href="#/sell">${live ? "Sell" : "Submit"} your comic</a></div>
        </div>
        <div class="fan">${fan.map((p, i) => html`<a href="#/book/${p.id}" style="--i:${i}"><img src="${coverSrc(p, true)}" alt="${p.title}" width="480" height="720" /></a>`)}</div>
      </div></section>

      ${others.length ? html`<section class="wrap band"><div class="band-head"><h2>New from creators</h2><a href="#/shop?from=indie">See all</a></div>
        <div class="grid">${others.slice(0, 10).map(card)}</div></section>` : ""}

      <section class="wrap band"><div class="band-head"><h2>Katha Studio originals</h2><a href="#/shop?from=original">See all</a></div>
        <div class="grid">${comics.map(card)}</div></section>

      <section class="wrap band"><a class="spread" href="#/book/${novel.id}">
        <img src="${coverSrc(novel)}" alt="" loading="lazy" width="960" height="1440" />
        <span class="spread-copy"><strong>${novel.title}</strong><span>An illustrated thriller by ${novel.author}. ${novel.description}</span><em>Read free</em></span></a></section>

      <section class="wrap band"><h2>Browse by genre</h2>
        <div class="genres">${genres.map((g) => html`<a href="#/shop?genre=${encodeURIComponent(g)}">${g}</a>`)}</div></section>

      <section class="wrap band"><div class="band-head"><h2>Meet the characters</h2><a href="#/characters">See all ${characters.length}</a></div>
        <div class="faces">${characters.slice(0, 7).map((c) => html`<a href="#/characters"><img src="${asset(c.portrait)}" alt="" loading="lazy" width="320" height="320" /><span>${c.name}</span></a>`)}</div></section>

      <section class="sell-band"><div class="wrap"><h2>Drawn a comic of your own?</h2>
        <p>${live ? "Upload your ebook, add a cover, and set your price in rupees." : "Send it to us and we’ll put it in the shop, free for everyone to read."}</p><a class="btn btn-main" href="#/sell">${live ? "See how selling works" : "Submit your comic"}</a></div></section>
    `),
  };
}

export async function shop(_id, params) {
  const f = Object.fromEntries(params);
  const all = [...(await indies()), ...originals];
  const items = search(all, f);
  const opt = (v, label, cur) => html`<option value="${v}" ${v === (cur || "") ? html`selected` : ""}>${label}</option>`;
  const only = (key, list) => list.filter((v) => all.some((p) => p[key] === v));
  const heading = f.q ? html`Results for “${f.q}”` : f.genre || (f.from === "original" ? "Katha Studio originals" : f.from === "indie" ? "From creators" : "All comics");
  return {
    title: f.q ? `Search: ${f.q}` : f.genre || "Shop",
    body: page(f.from === "original" ? "originals" : "shop", html`<div class="wrap page">
      <h1>${heading}</h1>
      <form class="filters" data-filters>
        ${f.q ? html`<input type="hidden" name="q" value="${f.q}" />` : ""}
        <label>Genre<select name="genre">${opt("", "All genres", f.genre)}${only("genre", GENRES).map((g) => opt(g, g, f.genre))}</select></label>
        <label>Language<select name="language">${opt("", "All languages", f.language)}${only("language", LANGUAGES).map((l) => opt(l, l, f.language))}</select></label>
        ${live ? html`<label>Price<select name="price">${opt("", "Any price", f.price)}${opt("free", "Free", f.price)}${opt("paid", "Paid", f.price)}</select></label>` : ""}
        ${live ? html`<label>From<select name="from">${opt("", "Everyone", f.from)}${opt("original", "Katha Studio", f.from)}${opt("indie", "Creators", f.from)}</select></label>` : f.from ? html`<input type="hidden" name="from" value="${f.from}" />` : ""}
        <label>Sort<select name="sort">${opt("", "Featured", f.sort)}${opt("title", "Title A to Z", f.sort)}${live ? [opt("low", "Price: low to high", f.sort), opt("high", "Price: high to low", f.sort)] : ""}</select></label>
      </form>
      <p class="result-count" role="status">${items.length} ${items.length === 1 ? "book" : "books"}</p>
      ${items.length ? html`<div class="grid">${items.map(card)}</div>`
        : empty("Nothing matches yet", "Try a different genre or a shorter search.", html`<a class="btn" href="#/shop">Clear filters</a>`)}
    </div>`),
    mount(root) {
      const form = root.querySelector("[data-filters]");
      form.addEventListener("change", () => {
        const next = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
        location.hash = `#/shop${next.size ? `?${next}` : ""}`;
      });
    },
  };
}

export async function findBook(id) {
  return originals.find((p) => p.id === id) || (await indies()).find((p) => p.id === id) || (cloud && (await cloud.get(id))) || (await device.get(id).catch(() => null));
}

export async function book(id) {
  const p = await findBook(id);
  if (!p) return null;
  const owned = cloud && user() && p.kind === "indie" && !p.device && !p.local ? (await cloud.purchases()).some((x) => x.id === id) : false;
  const own = p.kind === "indie" && !p.local && (p.device || p.owner === user()?.id);
  const at = progress.get(id);
  const related = [...originals, ...(await indies())].filter((x) => x.id !== id);
  const more = [...related.filter((x) => x.genre === p.genre), ...related.filter((x) => x.genre !== p.genre)].slice(0, 5);
  const facts = [
    ["Format", p.type || `${p.format.toUpperCase()} ebook`], ["Pages", p.page_count], ["Language", p.language],
    ["Genre", p.genreLabel || p.genre], ["Set in", p.place], ["Lead", p.hero],
    ["Age rating", p.age_rating && AGE_RATINGS[p.age_rating]], ["File size", p.file_size && `${(p.file_size / 1048576).toFixed(1)} MB`],
  ].filter(([, v]) => v);

  let actions;
  if (p.kind === "original") {
    actions = html`<a class="btn btn-main" href="${p.read}${at ? `/${at}` : ""}">${at ? `Continue from page ${at + 1}` : "Read free"}</a>
      ${p.watch ? html`<a class="btn" href="${p.watch}">Watch the video</a>` : ""}<a class="btn" href="${asset(p.pdf)}" download>Download PDF</a>`;
  } else if (p.local) {
    actions = html`<a class="btn btn-main" href="${p.pdf}" target="_blank" rel="noopener">Read free</a><a class="btn" href="${p.pdf}" download>Download PDF</a>`;
  } else if (own || owned) {
    actions = html`<button class="btn btn-main" type="button" data-download>Download ${p.format.toUpperCase()}</button>${own ? html`<a class="btn" href="#/sell/edit/${p.id}">Edit listing</a>` : ""}`;
  } else if (p.price_inr === 0) {
    actions = html`<button class="btn btn-main" type="button" data-claim>Add to my books</button>`;
  } else {
    actions = html`<button class="btn btn-main" type="button" data-cart>${cart.has(id) ? "Go to cart" : "Add to cart"}</button>`;
  }

  return {
    title: p.title,
    body: page("shop", html`<article class="wrap page product">
      <div class="product-cover"><span class="cover"><img src="${coverSrc(p)}" alt="Cover of ${p.title}" width="960" height="1440" />${priceBox(p)}</span></div>
      <div class="product-info">
        ${p.device ? html`<p class="note">Only you can see this. It is saved in this browser and is not on sale.</p>` : ""}
        ${own && !p.device && p.status !== "published" ? html`<p class="note">This listing is not on sale right now. Check its status in <a href="#/dashboard">My listings</a>.</p>` : ""}
        <h1>${p.title}</h1><p class="by">by ${p.author}</p>
        <p class="price">${rupees(p.price_inr)}</p>
        <div class="row">${actions}${p.device ? "" : saveButton(p)}</div>
        <div class="desc">${String(p.description).split(/\n+/).map((t) => html`<p>${t}</p>`)}</div>
        <dl class="facts">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
      </div>
      ${p.samples.length ? html`<section class="samples"><h2>Look inside</h2><div>${p.samples.map((s, i) => html`<img src="${p.kind === "original" ? asset(s) : s}" alt="Sample page ${i + 1}" loading="lazy" />`)}</div></section>` : ""}
      </article>
      <section class="wrap band"><h2>More to read</h2><div class="grid">${more.map(card)}</div></section>`),
    mount(root) {
      root.querySelector("[data-cart]")?.addEventListener("click", (e) => {
        if (!cart.has(id)) {
          cart.add(id);
          toast("Added to your cart");
          e.target.textContent = "Go to cart";
        } else location.hash = "#/cart";
      });
      root.querySelector("[data-claim]")?.addEventListener("click", (e) => {
        if (!user()) return void (location.hash = `#/account?next=${encodeURIComponent(`/book/${id}`)}`);
        busy(e.target, "Adding…", async () => {
          await cloud.claimFree(id);
          location.hash = "#/my-books";
        });
      });
      root.querySelector("[data-download]")?.addEventListener("click", (e) => busy(e.target, "Preparing…", () => downloadBook(p)));
    },
  };
}

export async function downloadBook(p) {
  const a = document.createElement("a");
  a.href = p.device ? await device.download(p.id) : await cloud.download(p);
  if (p.device) a.download = `${p.title}.${p.format}`;
  a.click();
}

export async function charactersPage() {
  const books = { meera: "monsoon-meera", amma: "monsoon-meera", tara: "night-mail", chotu: "golden-auto", sonu: "golden-auto", priya: "ten-shadows", raja: "wrestlers-promise", guruji: "wrestlers-promise", vikram: "stepwell-clock", sana: "walking-ghazals", tashi: "solar-goat", leela: "tiffin-map", bommi: "net-of-lights" };
  return {
    title: "Characters",
    body: page("characters", html`<div class="wrap page"><h1>The characters</h1>
      <div class="cast">${characters.map((c) => {
        const b = originals.find((o) => o.id === books[c.id]);
        return html`<article><img src="${asset(c.portrait)}" alt="Portrait of ${c.name}" loading="lazy" width="640" height="640" />
          <div><h2>${c.name}</h2><p class="card-meta">${c.role}, ${c.place}</p><p>${c.bio}</p>${b ? html`<a href="#/book/${b.id}">Read ${b.title}</a>` : ""}</div></article>`;
      })}</div></div>`),
  };
}
