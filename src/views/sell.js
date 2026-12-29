import { html, rupees } from "../lib/html.js";
import { GENRES, LANGUAGES, AGE_RATINGS, checkListing } from "../lib/listing.js";
import { shrinkImage } from "../lib/images.js";
import { config } from "../config.js";
import { live, cloud, user } from "../lib/market.js";
import { device } from "../lib/device.js";
import { indies } from "../catalog.js";
import { page, empty, toast, busy } from "./parts.js";

const signInFirst = (next, why) => ({
  title: "Sign in",
  body: page("sell", html`<div class="wrap page">${empty("Sign in first", why, html`<a class="btn btn-main" href="#/account?next=${encodeURIComponent(next)}">Sign in with email</a>`)}</div>`),
});

/** While everything is free, creators send their files and we add them by hand. */
const submit = () => ({
  title: "Submit your comic",
  body: page("sell", html`<div class="wrap page sell-page">
    <h1>Submit your comic</h1><p class="lede">Send us a finished comic and we’ll put it in the shop with your name on it. Every comic here is free to read.</p>
    <ol class="steps">
      <li><h2>Get your files ready</h2><p>One PDF of the comic and one upright cover image, about 1000 by 1500 pixels.</p></li>
      <li><h2>Send them</h2><p>Fill in the short form and drop in your files. You need a free GitHub account, and anyone can see what you send.</p></li>
      <li><h2>We add it to the shop</h2><p>We check each comic first. If something needs fixing, we’ll reply on your form.</p></li>
    </ol>
    <a class="btn btn-main" href="${config.submitUrl}" target="_blank" rel="noopener">Open the form</a>
    <p>Before you send it, read the <a href="#/seller-rules">creator rules</a>.</p></div>`),
});

export async function sell() {
  if (!live) return submit();
  return {
    title: "Sell your comic",
    body: page("sell", html`<div class="wrap page sell-page">
      <h1>Sell your comic</h1><p class="lede">Bring a finished comic, graphic novel or illustrated book. You choose the price, and readers download the file.</p>
      
      <div class="row"><a class="btn btn-main" href="#/sell/new">List a book</a><a class="btn" href="#/dashboard">My listings</a></div>
      <ol class="steps">
        <li><h2>Upload your book</h2><p>One PDF, EPUB or CBZ file up to 50 MB, plus a cover. Add up to four sample pages so readers can look inside.</p></li>
        <li><h2>Set your price</h2><p>Give it away free, or charge anything from ₹10 to ₹10,000. You can change the price later.</p></li>
        <li><h2>We check it</h2><p>Katha Studio looks at each book before it goes on sale. If something needs fixing, you’ll see a note in My listings.</p></li>
        <li><h2>Readers buy it</h2><p>Your book appears in the shop and in search. Only people who buy it can download the file.</p></li>
      </ol>
      <p>Before you upload, read the <a href="#/seller-rules">creator rules</a>.</p></div>`),
  };
}

export async function rules() {
  return {
    title: "Creator rules",
    body: page("sell", html`<div class="wrap page text-page"><h1>Creator rules</h1>
      <h2>Only send what is yours</h2><p>You must have made the book, or have written permission to share it. That includes the art, story, characters, fonts and translations. Fan comics and scans of published comics are not allowed.</p>
      <h2>Describe it honestly</h2><p>Use the real title, creator name, language and page count. Sample pages must come from the book.</p>
      <h2>Pick the right age rating</h2><p>Use 13+, 16+ or 18+ if the book has violence, strong language or mature themes. Pornography, sexual content involving minors, and content that promotes hatred or violence against people are not allowed at any rating.</p>
      <h2>Every book is checked</h2><p>We review new books, and any later change to the details or file. We may turn down or remove a book that breaks these rules.</p>
      ${live ? html`<h2>Readers keep what they buy</h2><p>If you hide a book, people who already have it can still download the copy they got.</p>` : ""}</div>`),
  };
}

const field = (name, label, control, hint) => html`<div class="field" data-field="${name}"><label for="f-${name}">${label}</label>${hint ? html`<p class="hint" id="h-${name}">${hint}</p>` : ""}${control}<p class="error" id="e-${name}"></p></div>`;

export async function listingForm(action, _params, rest) {
  if (!live) return { redirect: "#/sell" };
  const id = action === "edit" ? rest[0] : null;
  if (!user()) return signInFirst(`/sell/${action}${id ? `/${id}` : ""}`, "You need an account so readers can find you and you can get paid.");
  const store = cloud;
  const old = id ? await store.get(id) : null;
  if (id && (!old || old.owner !== user().id)) return null;
  const v = old || {};
  const options = (list, cur, first) => html`<option value="">${first}</option>${list.map(([k, l]) => html`<option value="${k}" ${String(cur) === String(k) ? html`selected` : ""}>${l}</option>`)}`;
  const same = (l) => l.map((x) => [x, x]);
  const paid = old ? old.price_inr > 0 : true;

  return {
    title: id ? "Edit listing" : "List a book",
    body: page("sell", html`<div class="wrap page"><h1>${id ? "Edit your listing" : "List a book"}</h1>
      <form class="listing-form" novalidate>
        <div class="form-main">
          <fieldset><legend>The book</legend>
            ${field("ebook", "Ebook file", html`<input id="f-ebook" name="ebook" type="file" accept=".pdf,.epub,.cbz" />`, id ? `Leave empty to keep the current ${v.format.toUpperCase()} file.` : "PDF, EPUB or CBZ, up to 50 MB.")}
            ${field("cover", "Cover image", html`<input id="f-cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" />`, id ? "Leave empty to keep the current cover." : "Upright covers look best, about 1000 by 1500 pixels.")}
            ${field("samples", "Sample pages (optional)", html`<input id="f-samples" name="samples" type="file" accept="image/jpeg,image/png,image/webp" multiple />`, `Up to 4 images that anyone can see before buying.${id ? " New ones replace the old set." : ""}`)}
          </fieldset>
          <fieldset><legend>Details</legend>
            ${field("title", "Title", html`<input id="f-title" name="title" maxlength="120" value="${v.title || ""}" />`)}
            ${field("author", "Creator name", html`<input id="f-author" name="author" maxlength="80" value="${v.author || ""}" />`, "The name readers will see.")}
            ${field("description", "Description", html`<textarea id="f-description" name="description" rows="6" maxlength="3000">${v.description || ""}</textarea>`, "What happens, and who is it for?")}
            <div class="two">
              ${field("genre", "Genre", html`<select id="f-genre" name="genre">${options(same(GENRES), v.genre, "Choose")}</select>`)}
              ${field("language", "Language", html`<select id="f-language" name="language">${options(same(LANGUAGES), v.language, "Choose")}</select>`)}
              ${field("age_rating", "Age rating", html`<select id="f-age_rating" name="age_rating">${options(Object.entries(AGE_RATINGS), v.age_rating, "Choose")}</select>`)}
              ${field("page_count", "Number of pages", html`<input id="f-page_count" name="page_count" type="number" inputmode="numeric" min="1" max="5000" value="${v.page_count || ""}" />`)}
            </div>
          </fieldset>
          <fieldset><legend>Price</legend>
            <div class="choice"><label><input type="radio" name="pricing" value="paid" ${paid ? html`checked` : ""} /> Set a price</label><label><input type="radio" name="pricing" value="free" ${paid ? "" : html`checked`} /> Free</label></div>
            ${field("price_inr", "Price in rupees", html`<span class="money"><span aria-hidden="true">₹</span><input id="f-price_inr" name="price_inr" type="number" inputmode="numeric" min="10" max="10000" step="1" value="${v.price_inr || ""}" /></span>`, "₹10 to ₹10,000, in whole rupees.")}
          </fieldset>
          <div class="field" data-field="rights"><label class="check"><input id="f-rights" type="checkbox" name="rights" /> I made this book or have written permission to sell it, and it follows the <a href="#/seller-rules" target="_blank" rel="noopener">creator rules</a>.</label><p class="error" id="e-rights"></p></div>
          <p class="form-error" role="alert"></p>
          <div class="row"><button class="btn btn-main" data-submit>${id ? "Save and send for review" : "Send for review"}</button><a class="btn" href="#/dashboard">Cancel</a></div>
        </div>
        <aside class="form-preview" aria-label="Preview"><h2>In the shop</h2>
          <div class="card"><span class="cover"><img alt="" ${old ? html`src="${old.cover}"` : html`hidden`} /><span class="cover-blank" ${old ? html`hidden` : ""}>Your cover</span><span class="price-box" data-p="price"></span></span>
          <h3 data-p="title"></h3><p class="card-by" data-p="author"></p><p class="card-meta" data-p="genre"></p></div></aside>
      </form></div>`),
    mount(root) {
      const form = root.querySelector(".listing-form");
      const el = form.elements;
      const show = (k) => form.querySelector(`[data-p="${k}"]`);
      const data = () => ({
        title: el.title.value.trim(), author: el.author.value.trim(), description: el.description.value.trim(),
        genre: el.genre.value, language: el.language.value, age_rating: el.age_rating.value,
        page_count: Number(el.page_count.value), price_inr: el.pricing.value === "free" ? 0 : Number(el.price_inr.value) || -1,
        rights: el.rights.checked,
      });
      const refresh = () => {
        const d = data();
        const free = d.price_inr === 0;
        show("title").textContent = d.title || "Your title";
        show("author").textContent = d.author || "Creator name";
        show("genre").textContent = d.genre || "Genre";
        show("price").textContent = d.price_inr < 0 ? "₹" : rupees(d.price_inr);
        show("price").classList.toggle("is-free", free);
        form.querySelector('[data-field="price_inr"]').hidden = free;
      };
      let previewUrl;
      el.cover.addEventListener("change", () => {
        const f = el.cover.files[0];
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const img = form.querySelector(".form-preview img");
        previewUrl = f && URL.createObjectURL(f);
        img.src = previewUrl || old?.cover || "";
        img.hidden = !img.getAttribute("src");
        form.querySelector(".cover-blank").hidden = !img.hidden;
      });
      form.addEventListener("input", (e) => {
        refresh();
        if (e.target.getAttribute("aria-invalid") === "true") {
          e.target.setAttribute("aria-invalid", "false");
          form.querySelector(`#e-${e.target.name}`).textContent = "";
        }
      });
      refresh();
      const showErrors = (errors) => {
        form.querySelectorAll("[data-field]").forEach((f) => {
          const name = f.dataset.field;
          f.querySelector(".error").textContent = errors[name] || "";
          const input = el[name];
          input.setAttribute("aria-invalid", String(Boolean(errors[name])));
          input.setAttribute("aria-describedby", `h-${name} e-${name}`);
        });
        form.querySelector("[aria-invalid=true]")?.focus();
      };
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertBox = form.querySelector(".form-error");
        alertBox.textContent = "";
        const d = data();
        const files = { cover: el.cover.files[0], ebook: el.ebook.files[0], samples: [...el.samples.files] };
        const check = await checkListing(d, files, { needFiles: !id });
        showErrors(check.errors);
        if (!check.ok) return;
        const button = form.querySelector("[data-submit]");
        button.disabled = true;
        button.textContent = "Uploading…";
        try {
          await store.save(id, d, {
            cover: files.cover && (await shrinkImage(files.cover, 960, 1440)),
            samples: await Promise.all(files.samples.map((s) => shrinkImage(s, 1400, 1400))),
            ebook: files.ebook, format: check.format,
          });
          toast("Sent for review");
          location.hash = "#/dashboard";
        } catch (err) {
          alertBox.textContent = `Your book was not saved. ${err.message}`;
          button.disabled = false;
          button.textContent = "Try again";
        }
      });
      return () => previewUrl && URL.revokeObjectURL(previewUrl);
    },
  };
}

const STATUS = { pending: "Being reviewed", published: "On sale", rejected: "Needs changes", unlisted: "Hidden", device: "Only in this browser" };

export async function dashboard() {
  if (!live) return { redirect: "#/sell" };
  if (!user()) return signInFirst("/dashboard", "Your listings are kept in your account.");
  const [mine, drafts, sales, upi] = await Promise.all([
    cloud.mine(), device.list().catch(() => []), cloud.sales(), cloud.payout(),
  ]);
  const sold = Object.fromEntries(sales.map((s) => [s.listing_id, s]));
  const total = sales.reduce((n, s) => n + Number(s.gross_inr), 0);
  const row = (l) => html`<li class="listing" data-id="${l.id}" ${l.device ? html`data-device` : ""}>
    <img src="${l.cover}" alt="" /><div class="listing-main"><h3><a href="#/book/${l.id}">${l.title}</a></h3>
      <p>${rupees(l.price_inr)}, ${l.format.toUpperCase()}</p><p class="status status-${l.status}">${STATUS[l.status]}</p>
      ${l.status === "rejected" && l.review_note ? html`<p class="note">Reviewer’s note: ${l.review_note}</p>` : ""}
      ${sold[l.id] ? html`<p>${sold[l.id].copies} sold, ${rupees(Number(sold[l.id].gross_inr))}</p>` : ""}</div>
    <div class="row">${l.device && live ? html`<button class="btn btn-main" type="button" data-act="upload">Send for review</button>` : html`<a class="btn" href="#/sell/edit/${l.id}">Edit</a>`}
      ${["published", "pending"].includes(l.status) ? html`<button class="btn" type="button" data-act="hide">Hide</button>` : ""}
      ${l.status === "unlisted" ? html`<button class="btn" type="button" data-act="resubmit">Send for review</button>` : ""}
      <button class="btn btn-quiet" type="button" data-act="remove">Delete</button></div></li>`;
  return {
    title: "My listings",
    body: page("sell", html`<div class="wrap page"><div class="band-head"><h1>My listings</h1><a class="btn btn-main" href="#/sell/new">List a book</a></div>
      
      ${mine.length ? html`<ul class="listings">${mine.map(row)}</ul>` : ""}
      ${drafts.length ? html`${live ? html`<h2>Saved in this browser</h2><p>These aren’t in your account yet.</p>` : ""}<ul class="listings">${drafts.map(row)}</ul>` : ""}
      ${!mine.length && !drafts.length ? empty("No books yet", "Your listings will show up here with their status and sales.", html`<a class="btn" href="#/sell">See how selling works</a>`) : ""}
      ${live ? html`<section class="payout"><h2>Getting paid</h2><p>Total sales so far: <strong>${total ? rupees(total) : "₹0"}</strong>. Katha Studio pays you by UPI.</p>
        <form data-payout><label for="upi">Your UPI ID</label><div class="row"><input id="upi" name="upi" required pattern="[A-Za-z0-9._\\-]{2,}@[A-Za-z0-9.\\-]{2,}" placeholder="name@bank" value="${upi}" /><button class="btn">Save UPI ID</button></div></form></section>` : ""}</div>`),
    mount(root, reload) {
      root.querySelectorAll("[data-act]").forEach((b) =>
        b.addEventListener("click", () => {
          const li = b.closest("[data-id]");
          const id = li.dataset.id;
          const onDevice = "device" in li.dataset;
          const act = b.dataset.act;
          if (act === "remove" && !confirm(`Delete “${li.querySelector("h3").textContent}”? This can’t be undone.`)) return;
          busy(b, "Working…", async () => {
            if (act === "upload") {
              const r = await device.files(id);
              await cloud.save(null, r.data, r);
              await device.remove(id);
            } else if (act === "remove") await (onDevice ? device : cloud).remove(id);
            else await cloud[act](id);
            await indies({ fresh: true });
            reload();
          });
        }),
      );
      root.querySelector("[data-payout]")?.addEventListener("submit", (e) => {
        e.preventDefault();
        busy(e.submitter, "Saving…", async () => {
          await cloud.savePayout(e.target.elements.upi.value.trim());
          toast("UPI ID saved");
        });
      });
    },
  };
}

export async function review() {
  if (!live) return null;
  if (!user()) return signInFirst("/review", "Only Katha Studio reviewers can open this page.");
  if (!(await cloud.isAdmin())) return null;
  const [queue, sellers] = await Promise.all([cloud.pending(), cloud.salesBySeller()]);
  return {
    title: "Review books",
    body: page("", html`<div class="wrap page"><h1>Books to review</h1>
      ${queue.length ? html`<ul class="listings">${queue.map((l) => html`<li class="listing" data-id="${l.id}"><img src="${l.cover}" alt="" /><div class="listing-main"><h3>${l.title}</h3>
        <p>by ${l.author}. ${rupees(l.price_inr)}, ${l.format.toUpperCase()}, ${l.page_count} pages, ${l.language}, ${l.genre}, ${AGE_RATINGS[l.age_rating]}</p><p>${l.description}</p>
        ${l.samples.map((s) => html`<img class="thumb" src="${s}" alt="Sample page" />`)}
        <label>Note to the seller<input data-note maxlength="500" /></label></div>
        <div class="row"><button class="btn" type="button" data-act="open">Download file</button><button class="btn btn-main" type="button" data-act="yes">Publish</button><button class="btn" type="button" data-act="no">Send back</button></div></li>`)}</ul>`
        : empty("All caught up", "New books from sellers will wait here for you.")}
      <h2>Sales by seller</h2>${sellers.length ? html`<div class="scroll"><table><thead><tr><th>Seller</th><th>UPI ID</th><th>Copies</th><th>Sales</th></tr></thead><tbody>${sellers.map((s) => html`<tr><td>${s.display_name || s.seller}</td><td>${s.upi_id || "Not added"}</td><td>${s.copies}</td><td>${rupees(Number(s.gross_inr))}</td></tr>`)}</tbody></table></div>` : html`<p>No sales yet.</p>`}</div>`),
    mount(root, reload) {
      root.querySelectorAll("[data-act]").forEach((b) =>
        b.addEventListener("click", () => {
          const li = b.closest("[data-id]");
          const l = queue.find((x) => x.id === li.dataset.id);
          const note = li.querySelector("[data-note]").value.trim();
          if (b.dataset.act === "no" && !note) return toast("Add a note so the seller knows what to fix");
          busy(b, "Working…", async () => {
            if (b.dataset.act === "open") return void window.open(await cloud.download(l), "_blank", "noopener");
            await cloud.review(l.id, b.dataset.act === "yes", note);
            await indies({ fresh: true });
            reload();
          });
        }),
      );
    },
  };
}
