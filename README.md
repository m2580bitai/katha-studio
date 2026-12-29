# Katha Studio

A comic shop for Indian stories: https://m2580bitai.github.io/katha-studio/

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test
```

- `src/books/`: the original comics and Night Ledger
- `src/creators.js`: free comics sent in by other creators, with files in `public/creators/`
- `src/views/`: pages of the store
- `art/images/`: full-size artwork. After changing it, run `npm run images`, then `npm run comic-pdfs` and `npm run book-pdf`
- `supabase/`: marketplace database and payment functions. See [docs/MARKETPLACE.md](docs/MARKETPLACE.md)

Pushing to `main` deploys the site.
