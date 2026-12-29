// Small per-browser state: cart, saved books and reading progress.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full storage: the store still works, it just forgets */
  }
};

function list(key) {
  return {
    all: () => read(key, []),
    has: (id) => read(key, []).includes(id),
    add: (id) => write(key, [...new Set([...read(key, []), id])]),
    remove: (id) => write(key, read(key, []).filter((x) => x !== id)),
    toggle(id) {
      this.has(id) ? this.remove(id) : this.add(id);
      return this.has(id);
    },
    clear: () => write(key, []),
  };
}

export const cart = list("katha.cart");
export const saved = list("katha.saved");

export const progress = {
  get: (id) => read("katha.progress", {})[id] || 0,
  set: (id, page) => write("katha.progress", { ...read("katha.progress", {}), [id]: page }),
  all: () => read("katha.progress", {}),
};
