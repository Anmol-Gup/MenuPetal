# MenuZest

A mobile restaurant menu publisher. React, TypeScript, Vite, Tailwind, a local shadcn/ui-style Button using Radix Slot and CVA, Lucide, React Router and Supabase. Guests need no account. No orders, payments or tracking.

## Local setup

Use Node 22.12+ (also tested with 20.20.2) and npm. From this repository run

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open the URL Vite prints. The homepage and /demo work without credentials. Restart Vite after configuration changes.

### Supabase

1. Create a new Supabase project. In its SQL editor run the entire file [001_menu.sql](supabase/migrations/001_menu.sql) once as the project administrator. It expects Supabase Auth, Storage and the standard anon and authenticated roles. It creates profiles for existing accounts and a trigger for new ones. No manual bucket creation is needed.
2. Enable email/password authentication. Configure the Site URL to your production HTTPS origin. Add the full /dashboard and /reset URLs to the redirect allowlist for both your production origin and http://localhost:5173 (adjust the port if needed). Configure mail delivery for production. Test confirmation and reset links from real mailboxes.
3. Copy the project API URL and **publishable** key (or legacy anon JWT) into .env.local. Vite embeds client variables in the browser. Never enter a secret or service-role key. Do not commit local environment files.

| Variable               | Value                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| VITE_SUPABASE_URL      | Project URL, e.g. https://PROJECT.supabase.co                                                                                |
| VITE_SUPABASE_ANON_KEY | sb_publishable_… or legacy anon key                                                                                          |
| VITE_PUBLIC_ORIGIN     | Stable lowercase HTTPS origin, e.g. https://menus.example.com, without a path. Use the same value in preview and production. |
| VITE_FOUNDING_PRICE    | Optional one-time price display including currency. Defaults to available on request.                                        |
| VITE_CONTACT_EMAIL     | Business contact shown in the footer and offer link. Set before launch.                                                      |

Leave the origin blank on localhost to test local QR downloads. A localhost link is specific to that device. Production downloads are disabled until the permanent origin is configured. Never use a deployment-specific Vercel URL.

## Publish your first menu

1. Choose Get Started, register, confirm your email if prompted and log in. Create a restaurant. Choose a permanent unique slug with 3–64 lowercase ASCII letters, numbers or single hyphens. Use a three-letter currency code. Leave publication off while preparing the menu.
2. Under Restaurant Profile add a logo and contact information. Use HTTPS links. Uploaded files must be JPEG, PNG or WebP up to 2 MiB. External dish image URLs must be HTTPS and are loaded by visitors directly.
3. Under Categories add an active category. Under Menu Management add dishes with a category, price and diet label. Edit sort order to reorder (lowest first). Hiding a category hides its dishes. Deleting a category deletes its dishes after confirmation. Mark sold out preserves the listing. Guests can refresh to see changes.
4. In Restaurant Profile enable Published and save. Open /menu/your-slug in a private browser. Check prices, filters and phone layout. Use New restaurant and the sidebar selector to manage other locations.
5. Open My QR Code. Check the exact link and use Copy Link, Download PNG or Download PDF. Small, Medium and Large use at least 1024, 1600 and 2400 pixels per side. qrcode renders black modules on white at integer scale, H correction and five quiet modules. jsPDF loads on demand to produce an A4 portrait poster. Print at actual size and keep the white border intact. Test a real phone scan before printing a batch. Menu content can change without reprinting. Changing the slug or domain requires replacing printed codes. An old slug can be claimed again.
6. Optional test data is available in [seed.sql](supabase/seed.sql). Replace owner@example.com with a registered address and run once in the SQL editor. This creates an unpublished sample with three dishes.

## Verify and deploy

```sh
npm run check
npm test
npm run build
```

Tests use PGlite with simulated Supabase roles and auth/storage tables. They execute the migration and seed, check ownership, publication, hidden entries, foreign keys and constraints. jsQR and pngjs decode generated PNGs. Test again on an isolated Supabase project with two real accounts. Verify cross-account writes fail, an anonymous browser cannot read drafts, image access expires after unpublishing, and email recovery works.

Push the project to your GitHub repository and import it in Vercel. Use the repo root, Vite preset, npm ci, npm run build and dist output. Assign a stable production domain. Set the five variables above in Vercel, update Supabase redirects and redeploy. vercel.json rewrites SPA deep links. Check direct navigation to /menu/your-slug and /reset. The build generates robots.txt and, with the origin configured, a homepage sitemap. Restaurant metadata is client-rendered and some social crawlers will not read it.

## Operational notes

Authorization is enforced in PostgreSQL. The dashboard filters by owner because signed-in users can also read public menus. Published restaurant rows, including their UUIDs and contact fields, are readable. The private menu-media bucket permits owner uploads to restaurant-specific paths. Signed URLs last up to one hour, including after publication changes. Replaced or orphaned uploads need administrative cleanup. File type checks do not provide server-side image transcoding. The page loader assumes a Supabase row limit of at least 500. Review the starter policy copy and configure pricing, support, email delivery, backups and usage limits before launch.
