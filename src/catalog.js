import { comics } from "./comics.js";
import { proseBooks } from "./books.js";
import { creatorComics } from "./creators.js";
import { asset } from "./lib/html.js";
import { cloud } from "./lib/market.js";

const GENRE_GROUP = {
  "Folk fantasy": "Folk & myth", "Noir mystery": "Mystery", "Action comedy": "Comedy", Adventure: "Adventure",
  "Sports fable": "Sports", "Time fantasy": "Fantasy", "Musical mystery": "Mystery",
  "Mountain adventure": "Adventure", "City fable": "Slice of life", "Sea fable": "Folk & myth",
};

const fromComic = (c) => ({
  id: c.id, kind: "original", type: "Comic", title: c.title, author: "Katha Studio", price_inr: 0,
  cover: c.cover, genre: GENRE_GROUP[c.genre], genreLabel: c.genre, language: "English", page_count: c.pages.length,
  place: c.place, hero: c.hero, description: c.logline, accent: c.accent, issue: c.issue,
  read: `#/read/${c.id}`, watch: `#/watch/${c.id}`, pdf: c.pdf,
  samples: [...new Set(c.pages.map((p) => p.image))].filter((i) => i.includes("panel")).slice(0, 4),
});
const fromBook = (b) => ({
  id: b.id, kind: "original", type: "Illustrated novel", title: b.title, author: b.author, price_inr: 0,
  cover: b.cover, genre: "Thriller", genreLabel: "Thriller", language: "English", page_count: b.achPages.length,
  place: "Chennai", hero: "Anika Varghese", description: b.logline, accent: "#a61c12",
  read: `#/books/${b.id}`, pdf: b.pdf, samples: [],
});

export const originals = [...comics.map(fromComic), ...proseBooks.map(fromBook)];

const submitted = creatorComics.map((c) => ({
  ...c, kind: "indie", local: true, price_inr: 0, format: "pdf", samples: [], cover: asset(c.cover), pdf: asset(c.pdf),
}));

let indieCache = null;
/** Books from other creators: ones added by hand, plus the marketplace when it is on. */
export async function indies({ fresh = false } = {}) {
  if (!cloud) return submitted;
  if (!indieCache || fresh) indieCache = await cloud.published();
  return [...indieCache, ...submitted];
}

export function search(items, { q = "", genre = "", language = "", price = "", from = "", sort = "" }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((p) => {
    const text = [p.title, p.author, p.description, p.genre, p.genreLabel, p.language, p.place, p.hero].join(" ").toLowerCase();
    return (
      words.every((w) => text.includes(w)) &&
      (!genre || p.genre === genre) &&
      (!language || p.language === language) &&
      (!price || (price === "free" ? p.price_inr === 0 : p.price_inr > 0)) &&
      (!from || p.kind === from)
    );
  });
  if (sort === "title") found.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "low") found.sort((a, b) => a.price_inr - b.price_inr);
  if (sort === "high") found.sort((a, b) => b.price_inr - a.price_inr);
  return found;
}
