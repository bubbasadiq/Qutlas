# Qutlas order server

Prices steel orders itself, starts Paystack payments for that exact amount, records every order by email
before payment, confirms payments with Paystack, and sends site forms with their files and customer receipts.

## Emails you will get

- **Awaiting payment: steel order QS-…**: the full order and cost check, sent before the customer pays.
- **PAID: steel order QS-…**: Paystack has confirmed the full amount. Only now buy steel and book machines.
- **CHECK PAYMENT: … do not cut**: Paystack reported a payment that does not match the order.
- **Project request QT-…** and **Qutters Lab …**: site forms, with drawings and photos attached.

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

## Running it elsewhere (for example Nobus)

`node server/src/node.ts` on Node 22 or later, with the same settings as environment variables, behind HTTPS.

## Design assistant

The homepage box opens qutlas.com/design, where Claude draws the request with Qutlas stock and the steel engine
prices it. It switches on when the `ANTHROPIC_API_KEY` secret is set (create one at console.anthropic.com, and set a
monthly spend limit there). Each visitor can ask for 12 designs a minute. Without the key, the box goes to the
requirement form as before.
