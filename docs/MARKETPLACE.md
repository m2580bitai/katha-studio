# Turning on the marketplace

GitHub Pages only serves files, so accounts, uploads and payments run on two outside services:

- **Supabase**: accounts, database, private ebook storage and the payment functions
- **Razorpay**: takes the money

Until both steps below are done, everything in the shop is free, and `#/sell` sends creators to the link set as `submitUrl` in `src/config.js`.

## 1. Supabase

1. Create a project at supabase.com.
2. In **Authentication → URL Configuration**, set the Site URL to `https://m2580bitai.github.io/katha-studio/` and add the same address as a Redirect URL.
3. From this folder, load the database and functions:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   npx supabase functions deploy
   ```

4. Supabase's built-in email is only meant for testing and sends very few messages. Before launch, add your own email provider under **Authentication → SMTP**.

## 2. Razorpay

1. Open a Razorpay account and finish its identity checks. Start with **test mode** keys.
2. Set payments to be **captured automatically** in the Razorpay dashboard.
3. Add a webhook for the `order.paid` event, pointing to
   `https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-webhook`, with a long random secret.
4. Give the keys to Supabase. Never put them in this repository:

   ```bash
   npx supabase secrets set RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... RAZORPAY_WEBHOOK_SECRET=...
   ```

## 3. Connect the site

In GitHub, open **Settings → Secrets and variables → Actions → Variables** and add:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://YOUR_PROJECT_REF.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the project's public (anon or publishable) key |

Then run the "Deploy to GitHub Pages" workflow. Both values are meant to be public. Never use the `service_role` key here.

## 4. Make yourself the reviewer

Sign in on the site once, then run this in the Supabase SQL editor:

```sql
insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';
```

"Review books" then appears on your account page.

## How it works

- New books, and later changes to the details or file, wait for review. Price changes go live at once.
- Ebooks are private. Only the seller, reviewers and people who bought that file can download them.
- Prices are always read from the database, and a book unlocks only after Razorpay's signature is checked.
- Money arrives in **your** Razorpay account. Sellers add a UPI ID, the review page shows sales per seller, and you pay them yourself. The site does not take a commission, track payouts, or handle refunds.
- Buyers get a normal file with no copy protection.

Before taking real money, make one full purchase in test mode, and publish the terms, privacy, refund and contact pages Razorpay asks for. Ask an accountant about GST on ebook sales and on running a marketplace.
