// Listings kept in this browser only (IndexedDB). Used until the marketplace
// is connected, and afterwards to hand old drafts over to an account.
const open = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("katha-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("listings", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("listings", mode);
      const req = fn(tx.objectStore("listings"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error("This browser could not store the book"));
    });
  } finally {
    db.close();
  }
}

const urls = new Map();
const urlFor = (key, blob) => {
  if (urls.get(key)?.blob !== blob) {
    if (urls.has(key)) URL.revokeObjectURL(urls.get(key).url);
    urls.set(key, { blob, url: URL.createObjectURL(blob) });
  }
  return urls.get(key).url;
};

const view = (r) => ({
  ...r.data,
  id: r.id,
  kind: "indie",
  device: true,
  status: "device",
  format: r.format,
  file_size: r.ebook.size,
  cover: urlFor(`${r.id}:cover:${r.updated}`, r.cover),
  samples: r.samples.map((s, i) => urlFor(`${r.id}:s${i}:${r.updated}`, s)),
});

export const device = {
  async list() {
    const rows = await run("readonly", (s) => s.getAll());
    return rows.sort((a, b) => b.updated - a.updated).map(view);
  },
  async get(id) {
    const r = await run("readonly", (s) => s.get(id));
    return r ? view(r) : null;
  },
  files: (id) => run("readonly", (s) => s.get(id)),
  async save(id, data, { cover, ebook, samples, format }) {
    const old = id ? await run("readonly", (s) => s.get(id)) : null;
    const row = {
      id: id || crypto.randomUUID(),
      updated: Date.now(),
      data,
      cover: cover || old?.cover,
      ebook: ebook || old?.ebook,
      samples: samples?.length ? samples : old?.samples || [],
      format: format || old?.format,
    };
    await run("readwrite", (s) => s.put(row));
    return row.id;
  },
  remove: (id) => run("readwrite", (s) => s.delete(id)),
  async download(id) {
    const r = await run("readonly", (s) => s.get(id));
    return URL.createObjectURL(r.ebook);
  },
};
