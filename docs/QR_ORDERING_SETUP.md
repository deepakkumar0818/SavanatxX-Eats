# QR table ordering: setup

Set up the database first: see [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

Guests scan the QR on their table, order, call a waiter, pay and rate from their phone.
Staff open `/admin` on the website. All modules are described in [MODULE_DOCUMENTATION.md](MODULE_DOCUMENTATION.md).

All settings below go in `website-next/.env.local`. Restart the website after changing them.

## 1. Staff password (required)

```
ADMIN_PASSWORD=choose-a-long-password
```

It is for the first sign-in. As soon as an owner has a login under **Staff**, this password stops working.
To sign out every device, change `JWT_SECRET` (this also signs out customers).

## 2. Website address

| Setting | Used for |
|---|---|
| `PUBLIC_STORE_URL` | Receipt links |
| `NEXT_PUBLIC_STORE_URL` | The table QR codes and search engines |

Set both to the live address, for example `https://your-restaurant.com`. Without the second one, QR
codes use the address the staff page was opened with. It is read when the website is built, so run
`npm run build` again after changing it.

**Try it on a phone:** connect the phone and computer to the same Wi-Fi, run
`npm run build` and `npm start` in `website-next`, open the admin pages with the computer's
network address (for example `http://192.168.1.5:5173/admin`), and scan a code from Table QR Codes.

## 3. Menu and tables

1. In **Manage tables**, add every table.
2. In **Dishes**, press **Edit** on each dish and set spice level, allergens, minutes to
   prepare, sizes and extras, and portions in stock. Leave stock empty for dishes you do not count.
3. In **Table QR codes**, enter the live website address and print. Codes printed with a test
   address will not work for guests.

A dish leaves the menu by itself when its stock reaches 0. Restock it under **Live tables**.
Ingredients are separate: they are counted under **Stock** and leave it by the recipes.

## 4. Razorpay

1. Use the live `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. In the Razorpay dashboard, turn on automatic payment capture.
3. Add a webhook to `https://YOUR-WEBSITE/api/dine/webhook/razorpay` with the event
   `payment.captured`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`.

The webhook marks table bills, delivery orders and booking pre-orders as paid even if the guest closes the page
straight after paying.

## 5. WhatsApp

Everything else works without WhatsApp; messages are simply skipped.

```
WA_PHONE_ID=        # Phone number ID from the Meta app
WA_TOKEN=           # Permanent access token (temporary ones stop after a day)
WA_APP_SECRET=      # App secret from the Meta app settings
WA_VERIFY_TOKEN=    # Any word you choose
WA_TEMPLATE_LANG=en # Must match the language of the templates
STAFF_PHONE=        # With country code, e.g. 919876543210
OWNER_PHONE=
GOOGLE_REVIEW_URL=
```

Set the Meta webhook to `https://YOUR-WEBSITE/api/dine/webhook/whatsapp`, enter the same
verify token, and subscribe to `messages`. This is how ratings sent by WhatsApp arrive.

Create these templates in WhatsApp Manager and wait for approval. Names and the number of
variables must match exactly.

| Name | Text |
|---|---|
| `order_received` | Order received for Table {{1}}. Ready in about {{2}} minutes. |
| `table_needs_help` | Table {{1}} needs help. |
| `payment_receipt` | Thank you! Paid Rs {{1}} for Table {{2}}. Receipt: {{3}} See you again soon. |
| `meal_rating` | How was your meal? Reply with 1 to 5. |
| `low_rating_alert` | Table {{1}} rated {{2}}/5. Comment: {{3}} Please follow up. |
| `daily_report` | Today: {{1}} orders, Rs {{2}} sales. |
| `order_accepted` | Your order {{1}} is accepted. |
| `order_ready` | Your order {{1}} is ready. |
| `booking_confirmed` | Hello {{1}}, your table is booked for {{2}} at {{3}}. |
| `booking_reminder` | Hello {{1}}, we look forward to seeing you on {{2}} at {{3}}. |
| `payment_reminder` | A payment of Rs {{1}} is due for {{2}}. |
| `low_stock_alert` | Running low: {{1}}. |

Which of the newer ones are sent can be switched off under **Settings**. A campaign uses a marketing template of your own, without
variables, and only reaches customers who agreed.

Templates are needed because a guest who types a number on the menu page has not messaged the
restaurant first, and WhatsApp only allows free text within 24 hours of a guest's message.

## 6. Google reviews

Set `GOOGLE_REVIEW_URL`. Every guest who rates gets the same link, whatever the rating, because Google does not allow asking
only happy customers. Ratings of 1 to 3 also reach the owner by WhatsApp and appear under **Feedback**.

## 7. Good to know

- The rating question (20 minutes after payment) and the 11 PM report are timed jobs. How they run on Vercel is in
  [DEPLOYMENT.md](DEPLOYMENT.md).
- The daily report counts orders and money of every channel, less refunds.
- On the kitchen screen, tap **Turn on sound** once each time the page is opened.
- If two guests both pay the full bill at the same moment, both payments go through. Give one back
  with **Refund** in the order.
- If a table's link has been shared outside the restaurant, press **New QR** and print it again.
