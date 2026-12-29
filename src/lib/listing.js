// Rules for a seller's listing. The database enforces the same limits.
export const GENRES = [
  "Adventure", "Comedy", "Fantasy", "Folk & myth", "History", "Horror", "Kids", "Mystery",
  "Romance", "Science fiction", "Slice of life", "Sports", "Superhero", "Thriller",
];
export const LANGUAGES = [
  "English", "Hindi", "Hinglish", "Assamese", "Bengali", "Gujarati", "Kannada", "Malayalam",
  "Marathi", "Odia", "Punjabi", "Sanskrit", "Tamil", "Telugu", "Urdu", "No words",
];
export const AGE_RATINGS = { all: "All ages", 13: "13+", 16: "16+", 18: "18+" };

export const MIME = { pdf: "application/pdf", epub: "application/epub+zip", cbz: "application/vnd.comicbook+zip" };
export const MB = 1024 * 1024;
export const MAX_EBOOK = 50 * MB;
export const MAX_IMAGE = 10 * MB;

/** Work out the real format from the file's first bytes, not its name alone. */
export async function ebookFormat(file) {
  const b = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = String.fromCharCode(...b);
  if (text.includes("%PDF-")) return "pdf";
  if (text.startsWith("PK\x03\x04")) {
    if (text.includes("mimetypeapplication/epub+zip")) return "epub";
    if (/\.cbz$/i.test(file.name)) return "cbz";
  }
  return null;
}

export async function checkListing(d, { cover, ebook, samples = [] }, { needFiles = true } = {}) {
  const errors = {};
  const len = (s) => String(s || "").trim().length;
  if (len(d.title) < 2 || len(d.title) > 120) errors.title = "Add a title of 2 to 120 characters.";
  if (len(d.author) < 2 || len(d.author) > 80) errors.author = "Add the creator’s name.";
  if (len(d.description) < 40 || len(d.description) > 3000)
    errors.description = `Write at least 40 characters. You have ${len(d.description)}.`;
  if (!GENRES.includes(d.genre)) errors.genre = "Choose a genre.";
  if (!LANGUAGES.includes(d.language)) errors.language = "Choose a language.";
  if (!(d.age_rating in AGE_RATINGS)) errors.age_rating = "Choose an age rating.";
  if (!Number.isInteger(d.page_count) || d.page_count < 1 || d.page_count > 5000)
    errors.page_count = "Enter the number of pages, from 1 to 5,000.";
  if (!Number.isInteger(d.price_inr) || (d.price_inr !== 0 && (d.price_inr < 10 || d.price_inr > 10000)))
    errors.price_inr = "Set a whole-rupee price from ₹10 to ₹10,000, or choose Free.";
  if (!d.rights) errors.rights = "Confirm that you have the right to sell this book.";

  const badImage = (f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE;
  if (cover) {
    if (badImage(cover)) errors.cover = "Use a JPG, PNG or WebP image under 10 MB.";
  } else if (needFiles) errors.cover = "Add a cover image.";
  if (samples.length > 4 || samples.some(badImage)) errors.samples = "Add up to 4 JPG, PNG or WebP images under 10 MB each.";
  let format;
  if (ebook) {
    format = await ebookFormat(ebook);
    if (!format) errors.ebook = "This file isn’t a PDF, EPUB or CBZ.";
    else if (ebook.size > MAX_EBOOK) errors.ebook = "The file must be under 50 MB. Try exporting it with smaller images.";
  } else if (needFiles) errors.ebook = "Add your ebook file.";
  return { errors, format, ok: Object.keys(errors).length === 0 };
}
