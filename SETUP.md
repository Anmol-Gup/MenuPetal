# MenuPetal setup and administration

> MenuPetal is currently free. Manual plan payments, plan administration and reminder emails have been removed.

A mobile restaurant menu publisher. React, TypeScript, Vite, Tailwind, a local shadcn/ui-style Button using Radix Slot and CVA, Lucide, React Router and Supabase. Guests need no account. Owners can optionally accept WhatsApp requests. No payment processing or order tracking.

## Local setup

Use Node 22.12+ (also tested with 20.20.2) and npm. From this repository run

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open the URL Vite prints. The homepage and /demo work without credentials. Restart Vite after configuration changes.

### Supabase

1. Create a new Supabase project. In its SQL editor run the entire file [001_menu.sql](supabase/migrations/001_menu.sql) once as the project administrator. It expects Supabase Auth, Storage and the standard anon and authenticated roles. It creates profiles for existing accounts and a trigger for new ones. No manual bucket creation is needed. Then run [002_restaurant_profile.sql](supabase/migrations/002_restaurant_profile.sql) once. Continue with [003_hours_and_account_limit.sql](supabase/migrations/003_hours_and_account_limit.sql), [004_category_controls.sql](supabase/migrations/004_category_controls.sql) [005_publication.sql](supabase/migrations/005_publication.sql) and [006_dish_order.sql](supabase/migrations/006_dish_order.sql) for sorting dishes within a category. Run [007_menu_appearance.sql](supabase/migrations/007_menu_appearance.sql) to enable saved menu appearance settings. Then apply [008_menu_fonts.sql](supabase/migrations/008_menu_fonts.sql) for the expanded font picker. Apply [009_whatsapp_orders.sql](supabase/migrations/009_whatsapp_orders.sql) and then [010_order_methods_reviews.sql](supabase/migrations/010_order_methods_reviews.sql) followed by [011_remove_dine_in.sql](supabase/migrations/011_remove_dine_in.sql) and [012_manual_plans.sql](supabase/migrations/012_manual_plans.sql) before deploying the subscription UI. The four original styles are bundled locally. Additional styles request Google Fonts CSS and font files when previewed or selected. Allow fonts.googleapis.com for styles and fonts.gstatic.com for fonts if using a Content Security Policy. On an existing installation run only the missing migrations in order before deploying the new UI. This adds profile fields, cover image access, the slug availability check and a registry of current and previous menu slugs. No new environment variables or buckets are needed.
2. Enable email/password authentication. Configure the Site URL to your production HTTPS origin. Add the full /dashboard and /reset URLs to the redirect allowlist for both your production origin and http://localhost:5173 (adjust the port if needed). Configure mail delivery for production. Test confirmation and reset links from real mailboxes.
3. Copy the project API URL and **publishable** key (or legacy anon JWT) into .env.local. Vite embeds client variables in the browser. Never enter a secret or service-role key. Do not commit local environment files.

| Variable                | Value                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| VITE_SUPABASE_URL       | Project URL, e.g. https://PROJECT.supabase.co                                                                                |
| VITE_SUPABASE_ANON_KEY  | sb_publishable_… or legacy anon key                                                                                          |
| VITE_PUBLIC_ORIGIN      | Stable lowercase HTTPS origin, e.g. https://menus.example.com, without a path. Use the same value in preview and production. |
| VITE_CONTACT_EMAIL      | Email address for support and offer enquiries.                                                                               |
| VITE_WHATSAPP_NUMBER    | General support number with country code.                                                 |
| VITE_COMPANY_LEGAL_NAME | Optional override for AG Enterprises & Technologies (OPC) Pvt. Ltd.                                                          |
| VITE_COMPANY_WEBSITE    | Full HTTPS website URL. The contact email and WhatsApp number default to the MenuPetal support contacts.                          |

## Publish your first menu

1. Choose Get Started, register, confirm your email if prompted and log in. Create a restaurant. Review the generated slug or choose a unique slug with 3–64 lowercase ASCII letters, numbers or single hyphens. Use a three-letter currency code. New restaurants start as drafts. Manage currency, time zone and hours in Restaurant Profile. Use Overview for previews and publication, and Settings for your account.
2. On creation or in Restaurant Profile, add a logo, wide cover, cuisines, contact details and optional hours. When uploading during creation, a private draft is saved first to authorize uploads. If an upload fails, retry the same form or reopen the draft. Hours are hidden by default. Choose the same hours every day, different hours by day or 24-hour service. In the weekly schedule, unchecked days are closed. Earlier closing times indicate overnight service. Use HTTPS links. Uploaded files must be JPEG, PNG or WebP up to 2 MiB. Existing HTTPS dish photos remain until replaced or removed. New dish photos use file uploads.
3. Under Categories add an active category. Under Menu Management add dishes with a category, price and diet label. Drag the category grip or use the arrow buttons to reorder. Suggestions are optional and editable. Hiding a category hides its dishes. Move or delete all dishes, including hidden ones, before deleting a category. Mark sold out preserves the listing. Guests can refresh to see changes.
4. Check the draft with Preview menu. From Overview choose Publish Menu and confirm. The restaurant needs a name, slug, currency, country, time zone and at least one active dish under an active category. Preview completion is recorded per restaurant in this browser after loading a menu with visible dishes. Open /menu/your-slug in a private browser. Check prices, filters and phone layout. Each account can create one restaurant, including drafts. Existing accounts with multiple restaurants can still switch between them and edit them.
5. Open My QR Code. Check the exact link and use Copy Link, Download PNG or Download PDF. Small, Medium and Large use at least 1024, 1600 and 2400 pixels per side. qrcode renders black modules on white at integer scale, H correction and five quiet modules. jsPDF loads on demand to produce an A4 portrait poster. Print at actual size and keep the white border intact. Test a real phone scan before printing a batch. Menu content can change without reprinting. New codes use /r/:restaurantId on the permanent origin. Renaming a restaurant or changing its slug does not change this address. Existing /menu/:slug prints continue to resolve because the migration reserves current slugs and records future changes. A slug lost before migration cannot be recovered automatically. Keep the hosting domain live and the restaurant published. Deleting the restaurant deletes its slug history.
6. Optional test data is available in [seed.sql](supabase/scripts/seed.sql). Replace owner@example.com with a registered address that has no restaurants and run once in the SQL editor. This creates an unpublished sample with three dishes.

## Account deletion and dashboard URLs

Deploy the delete-account Edge Function to the same Supabase project after migration 004. From the project root, with a logged-in Supabase CLI, run the following after replacing PROJECT_REF.

```sh
npx supabase functions deploy delete-account --project-ref PROJECT_REF
```

The function uses the server runtime's SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. Never add a privileged key to Vite. It verifies the session and password, requires DELETE, removes only the caller's menu-media files, then deletes the Auth user and cascaded data. The action covers all legacy locations. Storage and Auth cannot be rolled back together. If deletion fails during cleanup, some files may already be gone. Test only with a disposable account on a staging project.

Dashboard pages use /dashboard, /dashboard/profile, /dashboard/menu, /dashboard/categories, /dashboard/qr and /dashboard/settings. Availability filters use the filter query parameter. The private /preview/:restaurantId route verifies ownership. Keep the SPA rewrite for direct links and reloads.

## Verify and deploy

```sh
npm run check
npm test
npm run build
```

Tests use PGlite with simulated Supabase roles and auth/storage tables. They execute the migration and seed, check ownership, publication, hidden entries, foreign keys and constraints. jsQR and pngjs decode generated PNGs. Test again on an isolated Supabase project with two real accounts. Verify cross-account writes fail, an anonymous browser cannot read drafts, image access expires after unpublishing, and email recovery works.

Push the project to your GitHub repository and import it in Vercel. Use the repo root, Vite preset, npm ci, npm run build and dist output. Assign a stable production domain. Set the relevant variables above in Vercel, update Supabase redirects and redeploy. vercel.json rewrites SPA deep links. Check direct navigation to /menu/your-slug and /reset. The build generates robots.txt and, with the origin configured, a homepage sitemap. Restaurant metadata is client-rendered and some social crawlers will not read it.

## Operational notes

Authorization is enforced in PostgreSQL. The dashboard filters by owner because signed-in users can also read public menus. Published restaurant rows, including their UUIDs and contact fields, are readable. The private menu-media bucket permits owner uploads to restaurant-specific paths. Signed URLs last up to one hour, including after publication changes. Replaced or orphaned uploads need administrative cleanup. File type checks do not provide server-side image transcoding. The page loader assumes a Supabase row limit of at least 500. Review the starter policy copy and configure pricing, support, email delivery, backups and usage limits before launch.

## Branded authentication emails

In your hosted Supabase project, open Authentication → Emails → Templates. Select each template below, paste the corresponding HTML file into the source editor, set the subject and save.

| Template       | Subject                      | HTML                                                      |
| -------------- | ---------------------------- | --------------------------------------------------------- |
| Confirm signup | Verify your MenuPetal email   | [confirmation.html](supabase/templates/confirmation.html) |
| Reset password | Reset your MenuPetal password | [recovery.html](supabase/templates/recovery.html)         |

Keep all `{{ .ConfirmationURL }}` placeholders intact. Preview both templates and test signup and password recovery with a test account. Check that the links open /dashboard and /reset respectively. The support address is embedded in each HTML file. These templates are managed separately from Vercel. In Supabase Auth SMTP settings, set the sender name to MenuPetal.

## Takeaway payments and WhatsApp enquiries

Apply migrations in sequence through 020 before enabling checkout. The takeaway QR uses the restaurant’s UPI ID. Verify bank credits before approving payments.

Owners can turn on requests in Business Portfolio → Ordering. For takeaway, use INR and save a business UPI ID, including for previously enabled pickup menus. Each customer pays that business directly. Verify the 12-digit UPI reference and amount against your bank under Takeaway Orders. Screenshots are optional and deleted on review. Customers should save the private receipt link and refresh it after verification. If a payment succeeds but submission fails, reconcile directly with the business before making another payment.

Delivery and custom enquiries open a prefilled WhatsApp message. Customers send it manually and attach any reference photo directly in chat. Customers provide delivery addresses there. MenuPetal stores takeaway orders in the private schema. It does not store delivery or custom enquiries.

Google reviews are optional under Business Portfolio → Google Reviews, including in menu-only mode. Use a public Google review link such as https://g.page/r/PLACE_ID/review. Preview the destination before saving. Copy the thank-you message and send it manually after serving the customer. Disabling hides the template and retains the public link on the restaurant record. Remove the link and save to clear it.

## Migrations, access and suspension

Apply the migrations in order. Manual activation used 012–016, 018, 019 and 021, which are still required because later migrations build on them. Back up the database before production changes. Apply [027_free_publishing.sql](supabase/migrations/027_free_publishing.sql) **before** deploying the frontend, otherwise publishing fails with "Activate a plan before publishing."

Every business can publish and take orders. To suspend or restore one, run this in the SQL editor with its ID.

```sql
insert into menuzest_private.access(restaurant_id,plan,starts_at,source,complimentary,suspended)
values ('BUSINESS-ID'::uuid,'digital',now(),'admin_granted',true,true)
on conflict (restaurant_id) do update set suspended = true; -- false restores access
```

If the old reminder emails were set up, stop them in the SQL editor and delete the deployed function.

```sql
select cron.unschedule('menupetal-subscription-emails');
```

```sh
npx supabase functions delete subscription-emails --project-ref PROJECT_REF
```

### Install MenuPetal on a phone

Deploy the production build over HTTPS. Sign in, then choose **Install MenuPetal** in Settings. Use the browser’s home screen option if prompted. The dashboard manifest opens the admin screen for authorised admins and the overview for owners. Customer menus have no installation controls. A connection is required for all account and business operations. The service worker only handles failed dashboard navigations and does not cache business data.

## Dish portions

Apply [017_dish_portions.sql](supabase/migrations/017_dish_portions.sql) after migration 016. In Menu Management, add or edit a dish and enable **Offer different portion sizes**. Set each size’s price and availability. The dish status applies to all sizes. Existing dishes keep their single price.

Apply [022_delivery_minimum.sql](supabase/migrations/022_delivery_minimum.sql) after 021, then deploy the frontend. The minimum order then applies to delivery only.

Apply [023_order_flow.sql](supabase/migrations/023_order_flow.sql) after 022 and **before** deploying the frontend. It adds short order numbers, ready and collected stages, and keeps paid orders when a dish or price changes during payment.

Apply [024_delivery_area.sql](supabase/migrations/024_delivery_area.sql) to let owners add a delivery area note.

Apply [025_receipt_utr.sql](supabase/migrations/025_receipt_utr.sql) to show the UTR on the private order page.

Apply [026_dine_in_menu.sql](supabase/migrations/026_dine_in_menu.sql) before deploying to offer the browse-only **Dine-in** choice. Owners turn it on under Ordering. The checkbox stays hidden until this has run.
