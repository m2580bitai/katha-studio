import { html, asset } from "../lib/html.js";
import { comicById, comicVideo } from "../comics.js";
import { bookById } from "../books.js";
import { lifeReels, lifeReelById } from "../life-reels.js";
import { progress } from "../lib/local.js";
import { page } from "./parts.js";

const clamp = (v, max) => Math.min(Math.max(0, parseInt(v || "0", 10) || 0), max);

/** Keys, swipes and buttons shared by both readers. Returns a clean-up function. */
function turnPages(root, { go, index, last, onSpace }) {
  const step = (d) => {
    const next = Math.min(last, Math.max(0, index + d));
    if (next !== index) go(next);
  };
  const keys = (e) => {
    if (e.target.closest("input, select, textarea, video") || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === " " && onSpace && !e.target.closest("button, a")) {
      e.preventDefault();
      onSpace();
    }
  };
  addEventListener("keydown", keys);
  root.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => step(Number(b.dataset.step))));
  root.querySelector("[data-jump]")?.addEventListener("change", (e) => go(Number(e.target.value)));
  let x = null;
  let y = 0;
  const stage = root.querySelector("[data-swipe]");
  stage.addEventListener("touchstart", (e) => ([x, y] = [e.touches[0].clientX, e.touches[0].clientY]), { passive: true });
  stage.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - x;
    if (x !== null && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(e.changedTouches[0].clientY - y)) step(dx < 0 ? 1 : -1);
    x = null;
  });
  return () => removeEventListener("keydown", keys);
}

const controls = (index, last, extra) => html`<div class="reader-controls">
  <button class="btn" type="button" data-step="-1" ${index === 0 ? html`disabled` : ""}>Previous</button>
  <label><span class="sr">Go to page</span><select data-jump>${Array.from({ length: last + 1 }, (_, i) => html`<option value="${i}" ${i === index ? html`selected` : ""}>${i + 1} of ${last + 1}</option>`)}</select></label>
  ${extra || ""}
  <button class="btn btn-main" type="button" data-step="1" ${index === last ? html`disabled` : ""}>Next</button></div>`;

export async function readComic(id, _params, rest) {
  const c = comicById(id);
  if (!c) return null;
  const last = c.pages.length - 1;
  const index = clamp(rest[0], last);
  const playing = rest[1] === "play";
  const p = c.pages[index];
  const to = (i, play = playing) => `#/read/${id}/${i}${play ? "/play" : ""}`;
  return {
    title: `${c.title}, page ${index + 1}`,
    keepScroll: true,
    body: html`<div class="reader" style="--accent:${c.accent}">
      <header class="reader-head"><a href="#/book/${id}">Close</a><strong>${c.title}</strong><a href="${asset(c.pdf)}" download>PDF</a></header>
      <main id="main" tabindex="-1">
        <div class="stage" data-swipe><img src="${asset(p.image)}" alt="Illustration for page ${index + 1}" class="${p.image.includes("cover") ? "tall" : ""}" />
          ${c.mood === "rain" ? html`<i class="fx-rain"></i>` : ""}<span class="sfx" aria-hidden="true">${p.sfx}</span></div>
        <div class="page-text"><p class="caption">${p.caption}</p>
          <blockquote><cite>${p.speaker}</cite>${p.balloon}</blockquote><p>${p.story}</p></div>
        ${controls(index, last, html`<button class="btn" type="button" data-play aria-pressed="${playing ? "true" : "false"}">${playing ? "Pause" : "Autoplay"}</button>`)}
        ${index === last ? html`<p class="the-end">The end. <a href="#/shop?from=original">Pick your next comic</a></p>` : ""}
      </main></div>`,
    mount(root) {
      progress.set(id, index === last ? 0 : index);
      const go = (i) => location.replace(to(i));
      const toggle = () => location.replace(to(index, !playing));
      root.querySelector("[data-play]").addEventListener("click", toggle);
      const stopKeys = turnPages(root, { go, index, last, onSpace: toggle });
      if (index < last) new Image().src = asset(c.pages[index + 1].image);
      const timer = playing && setTimeout(() => location.replace(index < last ? to(index + 1) : to(index, false)), 9000);
      return () => {
        stopKeys();
        clearTimeout(timer);
      };
    },
  };
}

export async function readNovel(id, _params, rest) {
  const b = bookById(id);
  if (!b) return null;
  const last = b.achPages.length - 1;
  const index = clamp(rest[0], last);
  const p = b.achPages[index];
  return {
    title: `${b.title}, page ${index + 1}`,
    keepScroll: true,
    body: html`<div class="reader reader-novel" style="--accent:#a61c12">
      <header class="reader-head"><a href="#/book/${id}">Close</a><strong>${b.title}</strong><a href="${asset(b.pdf)}" download>PDF</a></header>
      <main id="main" tabindex="-1"><div class="stage" data-swipe><img src="${asset(p.image)}" alt="" class="${p.image.includes("cover") ? "tall" : ""}" /></div>
        <div class="page-text">
          ${p.type === "cover" ? html`<h1>${p.title}</h1><p>${p.subtitle}</p><p>${p.caption}</p>` : ""}
          ${p.type === "chapter" ? html`<h1><small>Chapter ${p.chapter}</small>${p.title}</h1>` : ""}
          ${p.type === "story" ? html`<p class="card-meta">Chapter ${p.chapter}: ${p.title}</p><p class="prose">${p.caption}</p>` : ""}
          ${p.type === "end" ? html`<h1>${p.title}</h1><p>${p.caption}</p>` : ""}
        </div>${controls(index, last)}</main></div>`,
    mount(root) {
      progress.set(id, index === last ? 0 : index);
      return turnPages(root, { go: (i) => location.replace(`#/books/${id}/${i}`), index, last });
    },
  };
}

export async function watch(id) {
  const c = comicById(id);
  if (!c) return null;
  return {
    title: `Watch ${c.title}`,
    body: page("shop", html`<div class="wrap page watch"><h1>${c.title}</h1>
      <video controls playsinline preload="metadata" poster="${asset(c.pages[1].image)}"><source src="${asset(comicVideo(c))}" type="video/mp4" /></video>
      <p>The whole book, read aloud with narration and dialogue. About 5 minutes, in English.</p>
      <div class="row"><a class="btn btn-main" href="#/read/${id}">Read it instead</a><a class="btn" href="#/book/${id}">Book details</a></div></div>`),
  };
}

export async function reels(id) {
  if (!id)
    return {
      title: "Reels",
      body: page("reels", html`<div class="wrap page"><h1>Reels</h1><p class="lede">Short Hindi life stories told with comic panels. Turn the sound on.</p>
        <div class="reel-list">${lifeReels.map((r) => html`<a href="#/reels/${r.id}"><img src="${asset(r.poster)}" alt="" loading="lazy" /><span><strong>${r.title}</strong>${r.theme}</span></a>`)}</div></div>`),
    };
  const r = lifeReelById(id);
  if (!r) return null;
  return {
    title: r.title,
    body: page("reels", html`<div class="wrap page reel-page"><video controls playsinline preload="metadata" poster="${asset(r.poster)}"><source src="${asset(r.video)}" type="video/mp4" /></video>
      <div><h1>${r.title}</h1><p class="lede">${r.end}</p><p>In Hindi. Turn the sound on.</p>
        <div class="row"><a class="btn btn-main" href="${asset(r.video)}" download="${r.downloadName}">Download video</a><a class="btn" href="#/reels">All reels</a></div></div></div>`),
  };
}
