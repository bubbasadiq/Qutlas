# Qutlas order server

Takes in every request with its files and keeps the part record. Nothing waits on an email: they queue and go out five a second.

## Prices

Every design is priced by the team. The site shows no price for any material. When a request has steel in it that can be cut from a
list, its page under `/orders` shows our own guide price, worked out from `app/lib/steel-rates.ts`. That price is never put in an
email, and the rates are never in the site's own code: the site build stops if they are.

The server can still price steel and take the payment by itself. That is for the next stage: set `ONLINE_PRICES` to `"on"` in
`wrangler.toml`. Payments started before it was switched off still come in and are still confirmed.

## See the orders

Open `https://api.qutlas.com/orders`. It emails a code to the orders inbox, and stays open on that device for 60 days. Paid orders,
unpaid ones, requests and their files are all there, even on a day when the email allowance runs out.

## The part record

`https://qutlas.com/record/` opens with the same emailed code. It shows what is paid for and ready to make, every job, every sheet and what has been learned.

1. **Make its parts** on an order turns its drawing and cut list into parts. The customer is emailed a link to follow them.
2. Send the workshop its link. It shows that one job, says what to set the press to, and takes the sheet number and the measurements. It stops when the job is finished.
3. Pass each sheet and each part. Whoever measured something cannot be the one who passes it.
4. Finish the job. The customer is told, and keeps the link.

Every measured bend changes what the next workshop is told. Nothing measured is ever sent to a customer or put in the site's own code.
The record has a store of its own (`Record_`), made by the first deploy that has it. There is nothing to set up.

## Emails you will get

- **PAID: steel order QS-…**: Paystack has confirmed the full amount. The whole cut list and cost check are in it. Only now buy steel.
- **CHECK PAYMENT: … do not cut**: the payment does not match the order.
- **Project request QT-…** and **Qutters Lab …**: site forms, with drawings and photos attached.

Orders nobody has paid for send no email. They are on the orders page under Waiting.

`MAIL_A_DAY` in `wrangler.toml` is what the Resend plan allows: 100 on the free one. The last 20 are held for payments, and whatever does
not fit goes out after midnight UTC, which is 1am in Nigeria. On a paid plan make it `"0"`.

## How emails look

`src/letter.ts` dresses every email, to customers and to us, with one header and footer. The pictures are in `mail/mail/` and are served
from `api.qutlas.com/mail/`. To change one, save it under a new name (`header-2.jpg`), since mail apps keep the old one.

## Set up (once)

1. Cloudflare (free): create an account, then an API token from the "Edit Cloudflare Workers" template.
2. Resend (free tier): create an account, add the domain `qutlas.com`, add the DNS records it shows at Namecheap,
   wait for "Verified", then create an API key.
3. GitHub, Settings, Secrets and variables, Actions:
   - Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PAYSTACK_SECRET_KEY`, `RESEND_API_KEY`
   - Variables: `WHATSAPP_NUMBER` (already planned)
4. Run the "Deploy order server" workflow. Its log shows the server address, for example
   `https://qutlas-orders.<name>.workers.dev`. Open `<address>/api/health`: it should say payments and email are true.
5. Add the variable `API_URL` with that address, then rerun the site workflow.
6. Paystack dashboard, Settings, API Keys and Webhooks: set the live webhook URL to `<address>/api/paystack/webhook`.

Until `API_URL` is set, the site keeps working the old way.

## Deploying without GitHub

If GitHub cannot run the workflow, Cloudflare can deploy it from the same repository. In the Cloudflare dashboard open the `qutlas-orders`
Worker, Settings, Builds, connect the repository, and set:

- Build command: `node --test tests/server.test.mjs tests/steel.test.mjs tests/record.test.mjs`
- Deploy command: `npx wrangler deploy -c server/wrangler.toml`

The keys already on the Worker stay as they are. After it deploys, `https://api.qutlas.com/orders` opens.

## Design assistant

The homepage box opens qutlas.com/design, where Claude draws the request with Qutlas stock and the steel engine
prices it. It switches on when the `ANTHROPIC_API_KEY` secret is set (create one at console.anthropic.com, and set a
monthly spend limit there). Each visitor can ask for 12 designs a minute. Without the key, the box goes to the
requirement form as before.
