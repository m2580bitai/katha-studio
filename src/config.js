// Marketplace settings. Both Supabase values are public by design: the database
// rules in supabase/migrations decide what each visitor may read or change.
// While they are empty, the store runs without accounts, public uploads or
// payments, and creators send their comics through submitUrl.
// Setup steps: docs/MARKETPLACE.md
export const config = {
  // Where creators send their comics while the marketplace is off. This can be
  // any link, such as a Google Form or "mailto:someone@example.com".
  submitUrl: "https://github.com/m2580bitai/katha-studio/issues/new?template=submit-comic.yml",
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};
