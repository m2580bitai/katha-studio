import fs from "node:fs";
import path from "node:path";

// Run `npm run images` first: it makes the JPEGs these PDFs use.
import { jsPDF } from "jspdf";
import { comics } from "../src/comics.js";

const root = path.resolve(import.meta.dirname, "..");
const outDir = path.join(root, "public", "pdfs");
fs.mkdirSync(outDir, { recursive: true });
const cache = new Map();

function loadImage(rel) {
  const file = path.join(root, ".cache/pdf-art", `${path.basename(rel, ".png")}.jpg`);
  if (!cache.has(file)) {
    const jpg = fs.readFileSync(file);
    const data = `data:image/jpeg;base64,${jpg.toString("base64")}`;
    cache.set(file, { data, ...new jsPDF().getImageProperties(data) });
  }
  return cache.get(file);
}

/** Fit a picture inside a box without stretching it, on a dark mat. */
function fitImage(pdf, { data, width, height }, x, y, boxW, boxH, alias) {
  const scale = Math.min(boxW / width, boxH / height);
  const w = width * scale;
  const h = height * scale;
  pdf.setFillColor(26, 18, 8);
  pdf.rect(x, y, boxW, boxH, "F");
  pdf.addImage(data, "JPEG", x + (boxW - w) / 2, y + (boxH - h) / 2, w, h, alias, "FAST");
}

function filename(title) {
  return `${title.replace(/[^\w]+/g, "-")}.pdf`;
}

for (const comic of comics) {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const w = 210;
  const h = 297;

  pdf.setFillColor(26, 18, 8);
  pdf.rect(0, 0, w, h, "F");
  pdf.setTextColor(243, 230, 204);
  pdf.setFont("times", "bold");
  pdf.setFontSize(26);
  pdf.text("KATHA STUDIO", 16, 36);
  pdf.setFontSize(20);
  pdf.text(comic.title, 16, 52);
  pdf.setFont("times", "italic");
  pdf.setFontSize(12);
  pdf.text(pdf.splitTextToSize(comic.logline, 178), 16, 64);
  pdf.setFont("times", "normal");
  pdf.setFontSize(11);
  pdf.text(`${comic.issue}  ·  ${comic.genre}  ·  ${comic.place}`, 16, 88);
  pdf.text(`Lead: ${comic.hero}  ·  ${comic.pages.length} pages`, 16, 96);
  pdf.text("Original Indian graphic book  ·  For personal reading", 16, 270);
  fitImage(pdf, loadImage(comic.cover), 48, 108, 114, 152, comic.cover);

  for (let i = 0; i < comic.pages.length; i++) {
    const page = comic.pages[i];
    pdf.addPage();
    pdf.setFillColor(243, 230, 204);
    pdf.rect(0, 0, w, h, "F");
    pdf.setDrawColor(26, 18, 8);
    pdf.setLineWidth(0.8);
    pdf.rect(8, 8, 194, 281);
    pdf.setTextColor(26, 18, 8);
    pdf.setFont("times", "bold");
    pdf.setFontSize(13);
    pdf.text(`${comic.title}  ·  ${comic.issue}`, 14, 17);
    pdf.setFontSize(10);
    pdf.text(`Page ${i + 1} of ${comic.pages.length}`, 14, 23);
    fitImage(pdf, loadImage(page.image), 14, 26, 182, 120, page.image);

    pdf.setFont("times", "italic");
    pdf.setFontSize(11);
    pdf.text(pdf.splitTextToSize(page.caption, 178), 16, 154);

    pdf.setFont("times", "normal");
    pdf.setFontSize(10);
    const story = pdf.splitTextToSize(page.story || "", 178);
    pdf.text(story.slice(0, 6), 16, 168);

    pdf.setFillColor(255, 253, 246);
    pdf.roundedRect(16, 198, 178, 48, 4, 4, "FD");
    pdf.setFont("times", "bold");
    pdf.setFontSize(9);
    pdf.text(String(page.speaker).toUpperCase(), 22, 208);
    pdf.setFont("times", "normal");
    pdf.setFontSize(12);
    pdf.text(pdf.splitTextToSize(`“${page.balloon}”`, 166), 22, 216);

    pdf.setFont("times", "bold");
    pdf.setFontSize(14);
    pdf.text(page.sfx, 16, 258);
    pdf.setFontSize(9);
    pdf.setFont("times", "italic");
    pdf.text("Katha Studio  ·  Original work", 16, 278);
  }

  const dest = path.join(outDir, filename(comic.title));
  fs.writeFileSync(dest, Buffer.from(pdf.output("arraybuffer")));
  console.log("wrote", dest, comic.pages.length, "pages");
}
