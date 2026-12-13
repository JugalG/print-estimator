# Print Estimator

Estimates, client quotes and (later) job dockets for an offset print broker.
React + TypeScript + Vite, installable as an app (PWA), with data in Supabase.

## What phase 1 does

- **Rate book**: facilities by estate and unit, process rates (fixed + per unit or per 1,000 + minimum), materials,
  labour and hamali, transport presets, named cost factors. Stale-rate warnings, bulk % change, CSV import/export.
- **Estimate builder**: job spec (quantities, ups, colours, sheet size, GSM, makeready, spoilage), steps added from the
  rate book or blank, formulas for units (`impressions`, `ceil(qty / box_capacity)`, …), several quantities priced
  side by side.
- **Profit panel**: cost, price, profit, margin and markup for each quantity; markup or margin mode; hidden buffer;
  GST; per piece / per 1,000 / lump-sum quoting with rounding; target mode that works back from a desired price or
  profit.
- **Outputs**: WhatsApp and email messages from editable templates, copy / share / mail buttons, client quote PDF and
  internal cost sheet PDF (browser "Save as PDF").
- Each step keeps its own copy of the rate it used, so editing the rate book never changes a saved estimate; the
  estimate shows when the rate book has moved on.

## Run it locally

```bash
npm install
npm run dev      # demo mode: no Supabase, data kept in this browser
npm test         # costing engine, sample data and database rules
npm run build
```

Without Supabase settings the app runs in **demo mode** with sample data in the browser. Production builds read
`.env.production`, which holds the Supabase URL and the **publishable** key. That key is meant to be public;
row-level security in the database decides who can read anything. Never commit the `service_role`/secret key or the
database password.

## One-time setup

1. **Supabase → Project Settings → Integrations → GitHub**: connect this repository, working directory `.`,
   production branch `main`, turn on **Deploy to production**. Migrations in `supabase/migrations` are then applied on
   every push to `main`.
2. **Supabase → Authentication → Users → Add user**: create the owner's login with email and password and tick
   auto-confirm. The **first account ever created becomes the owner** automatically.
3. **Supabase → Authentication → Sign In / Providers**: turn off **Allow new users to sign up**, so nobody else can
   create an account. (Anyone who did would see no data anyway.)
4. **Vercel**: import this repository itself (not a copy: if it is not listed, give the Vercel GitHub app access
   to it). Production branch `main`. Vite is detected automatically; no environment variables are needed. Every
   push to `main` then deploys.
5. **Supabase → Authentication → URL Configuration**: set **Site URL** to the Vercel address, so password-reset
   emails link to the app.
6. Open the Vercel address on the phone (Chrome → menu → **Install app**) and on the PC (Chrome or Edge → install
   icon in the address bar).

On first sign-in the app fills the rate book with sample values marked **Sample**. Replace them with real vendor rates
before quoting.

## Project layout

```
src/engine/       costing engine, formula parser, message templates (pure TypeScript, unit tested)
src/data/         record types, sample data, rate-book → step conversion, app data context
src/lib/          Supabase client, storage (Supabase or browser), CSV, sharing
src/components/   layout, login, editable table, estimate panels, print sheets
src/pages/        Home, Estimates, Estimate, Rate book, Messages, Settings
supabase/migrations/  database schema and access rules (tested in tests/migration.test.ts)
```

## Data model

Every collection (`facilities`, `rates`, `materials`, `labour`, `transport_presets`, `cost_factors`,
`message_templates`, `estimates`, `clients`, `settings`) is a table of `id` + `data jsonb`, so new fields need no
database change while the app matures. Access is limited to members; `public.members` holds roles (`owner`,
`staff`). Quote numbers come from `public.next_number(series)`.

## Next phases

2. Flow templates (five starter templates), template-based estimates, quote versions and status, clients.
3. Job docket, paper order to the mill, vendor work orders, delivery challans, jobs board, job close with billing
   summary for the accountant.
4. Actual vs estimate, staff accounts, offline estimates, Play Store wrapper, Tally export.
