// Marketplace settings. Both Supabase values are public by design: the database
// rules in supabase/migrations decide what each visitor may read or change.
// While they are empty, the store runs without accounts, public uploads or
// payments, and sellers can only prepare listings in their own browser.
// Setup steps: docs/MARKETPLACE.md
export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
};
