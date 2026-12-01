# Qutlas: materials and cutting

Qutlas helps customers request steel, wood and granite, including cut-to-size and custom work. Customers describe their requirements and can attach drawings. Staff review requests and prepare quotations outside the app; submitting a request is not an order or payment.

## Customer workflow

1. Browse the material examples or choose a service.
2. Select a material and describe the job, dimensions, quantity and delivery needs.
3. Optionally attach up to eight supported files, each no larger than 10 MB and together no larger than 40 MB.
4. Submit the request and keep the reference. Staff must review the scope, availability, price and timing before agreeing to any work.

The examples are not a stock list. No prices or availability are assumed. There is no instant quote, online checkout or customer-facing order tracking in the current workflow.

## Staff review

Visit `/admin` and sign in with a Supabase Auth account assigned the `customer_support` or `super_admin` role. Staff can view enquiries, their contact and specification details, download completed attachments, and update the status. Signed download links expire after five minutes. A status change does **not** create or send a quotation or notify the customer. Staff must monitor the queue and contact customers through an agreed separate process.

The staff workspace also contains **Quote rule drafts**, accessible to `pricing_manager` or `super_admin`. It saves immutable draft copies and previews prices for rectangular pieces cut from full stock sheets. Amounts are integers in the currency's minor unit; enter zero explicitly for a zero charge. The preview assumes a uniform grid, configured kerf and edge margins, charges for whole sheets and the full perimeter of each piece, adds setup and delivery, and rounds cutting and tax upward. It does not account for arbitrary shapes, drawing files, mixed cuts, finishing or manufacturing capabilities. It is an internal preview, **not a customer quote**.

Drafts cannot be approved or published yet. Binding instant quotes remain disabled until a tested approval workflow, authoritative calculation, transactional stock and capacity reservations, expiry/release, immutable customer quote snapshots, customer delivery, and the agreed commercial terms are implemented and validated. No pricing has been seeded.

## Setup

Use an isolated Supabase project for development and tests. Review and run [supabase/enquiry-setup.sql](supabase/enquiry-setup.sql) in that project. It creates the enquiry table, staff roles and private upload bucket for a fresh project. `CREATE TABLE IF NOT EXISTS` does **not** upgrade an existing table: compare its columns, constraints, indexes, policies and bucket configuration with the script before using an existing project. The bucket must be private. Do not apply it to production without a reviewed migration and backup.

To try draft quotation templates in an isolated project, run [supabase/quote-drafts-setup.sql](supabase/quote-drafts-setup.sql) after the enquiry setup, and assign a test user the `pricing_manager` role using the same reviewed server-side process. This development SQL and the draft workflow have not been tested against a running Supabase database. They do not create or alter production records.

Create a staff user through Supabase Auth, then assign `customer_support` through a reviewed server-side administrative process. For example, in the SQL editor, after replacing the UUID with the authorised user's Auth ID:

```sql
insert into public.qutlas_staff_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000000', 'customer_support');
```

Copy `.env.example` to `.env.local` and set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The secret key is server-only. Public credentials are needed for staff sign-in and customer file uploads; a request without files only needs server credentials.

```powershell
corepack pnpm install
corepack pnpm dev
```

Open `http://localhost:3000`. Never commit credentials or test against production customer data.

## Validation

```powershell
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
```

Before launch, test submission, retry, uploads, staff authorization and downloads against an isolated Supabase instance. Set up a monitored review routine, backups, file malware scanning, retention/deletion, abuse controls, privacy terms and operational monitoring. The repository does not implement these operations or automatic notifications.

## Structure and legacy code

- `app/materials/`, `app/services/`, `app/project/`: customer journey.
- `app/ProjectConfigurator.tsx` and `app/api/enquiries/`: request and upload flow.
- `app/admin/` and `app/api/admin/enquiry-*`: staff review.
- `app/site-data.ts`: informational material examples.
- `supabase/enquiry-setup.sql`: isolated enquiry setup.

The old `/shop` and `/checkout` URLs redirect to the request journey, and new order creation is disabled. Legacy account, order/payment callbacks and other commerce code remain temporarily; they are not part of the current offering. The redirects remove access to the old checkout, so confirm existing deployments, pending orders, payments and callbacks before deploying this change or removing the old commerce migration. Qutters Lab and the standalone HTML prototype are not part of the main navigation. Historical audit and benchmark notes in `docs/` describe earlier states, not the current offering.
