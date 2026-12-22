# Framed print orders

One Cloudflare Worker serves the website, takes orders, and erases old ones every day. Orders are closed until `ORDERS` is `open` and every key is in place.

- **Buying:** `/order` asks for the address. The server sets the price, saves the order and asks Razorpay for a payment. Razorpay gets the amount, order number, phone and email, never the postal address or poster.
- **Paid:** only a message signed by Razorpay marks an order as paid. The daily clean-up also asks Razorpay about payments, in case a message was lost.
- **Sending:** `/desk` lists orders and moves each one along: to print, printing, on its way, delivered. For the print file, paste the poster code into `npm run print-desk`.
- **Erasing:** at 3:30 every morning in India. Name, phone, email, address and poster go 365 days after delivery or a refund, and 7 days after an order nobody paid for. A paid order that hasn't arrived is never erased. The order number, size, amount, dates and payment ID stay. An unpaid order also keeps Razorpay's order number, so a very late payment can be matched and refunded.

If an order needs a look, or the clean-up stops, `/desk` says so at the top.

## Try it on this computer

Needs Node 22.19 or later. Copy `.dev.vars.example` to `.dev.vars` and fill in Razorpay **test** keys. Add `ORDERS=open` and `SITE=http://localhost:8787`.

    npx wrangler d1 execute unite-orders --local --config server/wrangler.jsonc --file server/schema.sql
    npm run orders

`npm test` needs none of this.

## Put it live

1. Update Node to 22.19 or later, then run `npx wrangler login`.
2. Run `npx wrangler d1 create unite-orders --config server/wrangler.jsonc`. Put the `database_id` it gives into `wrangler.jsonc`.
3. Run `npx wrangler d1 execute unite-orders --remote --config server/wrangler.jsonc --file server/schema.sql`.
4. In Cloudflare Zero Trust, add a self-hosted Access application for `unite.vittesh.com/desk`, open only to your email. Put its audience tag in `POLICY_AUD`, and `https://YOUR-TEAM.cloudflareaccess.com` in `TEAM_DOMAIN`.
5. In Razorpay, finish the business checks and make live API keys. In Account & Settings, keep automatic capture on. Add a webhook to `https://unite.vittesh.com/api/razorpay` for `order.paid`, `payment.captured` and `refund.processed`, with a long random secret.
6. Set each secret with `npx wrangler secret put NAME --config server/wrangler.jsonc`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
7. Turn on the `routes` line in `wrangler.jsonc`, run `npm run site:build`, then `npx wrangler deploy --config server/wrangler.jsonc`. Orders are still closed.
8. Open `/desk` signed in, and in a private window, which must be refused. The next morning, check `/desk` shows a clean-up date.
9. Fill in the empty details in `site/details.ts`. The site can't be built with orders open until they are all there. Replace the privacy wording with the text below.
10. Build the site with `VITE_ORDERS=open npm run site:build`, set `ORDERS` to `open`, and deploy. Buy one print yourself, check it says "To print" on `/desk`, then refund it in Razorpay and check it changes to "Refunded".
11. Build the app with `VITE_ORDERS=open` as well.

To stop taking orders, set `ORDERS` to `closed` and deploy. Payments already made still arrive.

## Privacy wording for when orders open

**Framed prints**, replacing the whole paragraph:

> You give us your name, phone, email and address on this website, with your poster's date, time, place and words. They are kept in our database at Cloudflare. Razorpay takes the payment. It gets your phone, email, order number and payment details, but not your postal address or poster from us. We never see your full card details. We share only what is needed with whoever prints and delivers your print.

**How long it is kept**, replacing the whole paragraph:

> What is on your phone stays until you delete it. For a framed print, your name, phone, email, address and poster are deleted automatically one year after delivery, or after a refund. If you don't pay, they are deleted after 7 days. The order number, size, amount, dates and payment ID stay in our records. Cloudflare's database backups can hold deleted details for up to 7 more days. If you write to us, we keep your email so we can help you. Ask us and we'll delete it, unless the law needs us to keep it.

Seven days is Cloudflare's period on the free plan. On the paid plan it is 30, so change the number if you upgrade.
[Cloudflare's page on this](https://developers.cloudflare.com/d1/reference/time-travel/)

In **Children**, change "continue to order a framed print" to "order a framed print".
