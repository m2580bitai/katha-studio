class Raw {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ENTITIES[c]);

function render(v) {
  if (v === null || v === undefined || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(render).join("");
  return v instanceof Raw ? v.value : escapeHtml(v);
}

/** Template tag that escapes every value, so seller text can never become markup. */
export function html(strings, ...values) {
  return new Raw(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ""), ""));
}

export const asset = (p) =>
  `${import.meta.env?.BASE_URL || "/"}${String(p).replace(/^\//, "").replace(/^(images\/(?!favicon).+)\.png$/, "$1.webp")}`;

export const rupees = (n) => (n === 0 ? "Free" : `₹${Number(n).toLocaleString("en-IN")}`);
