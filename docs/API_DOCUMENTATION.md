# API documentation

Every address starts with the address of the website. Answers are JSON: `{ "success": true, … }` or `{ "success": false, "message": "…" }`.
The message is written for people and can be shown as it is. Addresses ending in `.pdf` and reports with `format` send a file.

## Rules for the staff addresses (`/api/erp`)

| | |
| --- | --- |
| Sign in | `POST /api/admin/login` with `username` and `password`. Leave `username` out for the shared password, which works until the first owner has a login. The answer holds a `token`. |
| Token | Send it in the header `token` with every request. 401 = sign in again, 403 = the role does not allow this. |
| Branch | People who may see every branch can send the header `branch` with a branch id. For everyone else it is ignored. |
| Sending twice | Send a new `idempotency-key` header for each thing that is saved. If the same key arrives again, the first answer comes back and nothing is saved twice. |
| Lists | `page` starts at 1. The answer holds `rows` and the number of all rows. `q` searches. |
| Money | Rupees as numbers. Prices, discounts, tax and totals are always worked out by the server; amounts sent for them are ignored. |
| Time | Stored and sent in UTC. Days (`from`, `to`, `day`) are days in India, as `YYYY-MM-DD`. |

`?` marks what may be left out. The exact rules for each value stand next to the address in `website-next/src/server/erp/api-*.ts`.

## Orders, bills and payments

| | Address `/api/erp…` | Permission | Input |
| --- | --- | --- | --- |
| GET | `/pos/menu` | orders.create or orders.view | – |
| POST | `/orders/create` | orders.create | orderType, channel?, billId?, tableId?, phone?, customerName?, guests?, items, note?, priority?, address?, deliveryCharge?, externalRef?, requestId |
| GET | `/orders` | orders.view | q?, page?, stage?, type?, channel?, open? |
| GET | `/orders/details` | orders.view | billId |
| POST | `/orders/items/status` | kitchen.update or tables.service | itemIds, status |
| POST | `/orders/items/cancel` | orders.cancel | billId, itemIds, reason |
| POST | `/orders/cancel` | orders.cancel | billId, reason |
| POST | `/orders/discount` | discounts.give or discounts.approve | billId, percent?, flat?, reason?, approver? |
| POST | `/orders/coupon` | orders.create | billId, code? |
| POST | `/orders/points` | payments.take | billId, points |
| POST | `/orders/customer` | orders.create | billId, phone, name?, guests? |
| POST | `/orders/charges` | payments.take | billId, servicePercent, deliveryCharge |
| POST | `/orders/transfer` | orders.edit | billId, tableId |
| POST | `/orders/merge` | orders.edit | billId, intoId |
| POST | `/orders/split` | orders.edit | billId, items |
| POST | `/orders/pay` | payments.take | billId, payments |
| POST | `/orders/invoice` | payments.take | billId |
| POST | `/orders/reprint` | orders.view | billId, what |
| POST | `/orders/delivery` | delivery.manage or delivery.own | billId, step, method? |
| POST | `/orders/rider` | delivery.manage | billId, employeeId? |
| GET | `/deliveries` | delivery.manage or delivery.own | – |
| GET | `/deliveries/history` | delivery.manage or delivery.own | page?, q?, from?, to? (a rider sees only their own) |

## Kitchen, tables and reservations

| | Address `/api/erp…` | Permission | Input |
| --- | --- | --- | --- |
| GET | `/stations` | any staff | q?, page?, all? |
| POST | `/stations` | menu.manage | id?, name, categories?, sort?, isActive? |
| POST | `/stations/remove` | menu.manage | id |
| GET | `/kitchen` | kitchen.view | – |
| GET | `/kitchen/completed` | kitchen.view | – |
| GET | `/floor/scan` | tables.view | token (from the QR code of a table) |
| POST | `/calls/done` | tables.service or kitchen.update | id |
| POST | `/kitchen/priority` | kitchen.update | ticketId, priority |
| POST | `/kitchen/station` | kitchen.update | itemId, stationId? |
| GET | `/floor` | tables.view | – |
| POST | `/floor/status` | tables.service | tableId, status |
| POST | `/floor/waiter` | tables.service | tableId, waiterId? |
| POST | `/floor/layout` | tables.manage | tables |
| POST | `/floor/details` | tables.manage | id, floor, section?, tableType? |
| POST | `/floor/join` | orders.edit | tableId, intoId |
| POST | `/floor/separate` | orders.edit | tableId |
| GET | `/reservations` | reservations.view | q?, page?, from?, to?, status?, id? |
| GET | `/reservations/counts` | reservations.view | – |
| GET | `/reservations/month` | reservations.view | month |
| GET | `/reservations/tables` | reservations.view | date, time, guests?, except?, durationMins? |
| POST | `/reservations` | reservations.manage | id?, name, phone, email?, date, time, guests, tableId?, occasion?, specialRequests?, durationMins?, source?, advancePaid?, advanceMethod? |
| POST | `/reservations/status` | reservations.manage | id, status |
| POST | `/reservations/seat` | reservations.manage | id, tableId? |
| GET | `/booking-settings` | reservations.view | – |

## Stock, recipes and purchase

| | Address `/api/erp…` | Permission | Input |
| --- | --- | --- | --- |
| GET | `/locations` | inventory.view | q?, page?, all? |
| POST | `/locations` | inventory.manage | id?, name, isActive? |
| POST | `/locations/remove` | inventory.manage | id |
| GET | `/ingredients` | inventory.view | q?, page?, all? |
| POST | `/ingredients` | inventory.manage | id?, name, sku, category, description?, unit, purchaseUnit, unitsPerPurchase, minStock?, maxStock?, reorderLevel?, supplierId?, locationId?, isActive? |
| POST | `/ingredients/remove` | inventory.manage | id |
| POST | `/stock/move` | inventory.manage | itemId, type, quantity, reason, unitCost?, batchId?, batchNo?, expiry?, locationId? |
| POST | `/stock/transfer` | inventory.manage | batchId, locationId, quantity, reason |
| POST | `/stock/count` | inventory.manage | counts, note? |
| GET | `/stock/movements` | inventory.view | q?, page?, itemId?, type?, from?, to? |
| GET | `/stock/batches` | inventory.view | itemId? |
| GET | `/stock/cancelled` | inventory.view | – |
| POST | `/stock/return-cancelled` | inventory.manage | orderItemId |
| GET | `/recipes` | recipes.view | q?, page?, missing? |
| GET | `/recipes/details` | recipes.view | foodId |
| POST | `/recipes` | recipes.manage | foodId, portions, instructions?, prepMins?, ingredients |
| GET | `/suppliers` | purchase.view | q?, page?, all? |
| POST | `/suppliers` | suppliers.manage | id?, name, company?, contactPerson?, phone?, email?, address?, gstin?, category?, paymentDays?, openingBalance?, isActive? |
| POST | `/suppliers/remove` | suppliers.manage | id |
| GET | `/suppliers/details` | purchase.view | id |
| GET | `/suppliers/compare` | purchase.view | itemId |
| POST | `/suppliers/invoice` | suppliers.pay | supplierId, orderId?, invoiceNumber, invoiceDate, dueDate?, amount, tax? |
| POST | `/suppliers/pay` | suppliers.pay | supplierId, invoiceId?, amount, method, reference?, paidOn |
| GET | `/purchase/requests` | purchase.view | q?, page?, status? |
| POST | `/purchase/requests` | purchase.request | neededBy?, reason?, items |
| POST | `/purchase/requests/decide` | purchase.approve | id, approve, note? |
| GET | `/purchase/suggest` | purchase.view | – |
| GET | `/purchase/orders` | purchase.view | q?, page?, status?, supplierId? |
| GET | `/purchase/orders/details` | purchase.view | id |
| POST | `/purchase/orders` | purchase.order | id?, supplierId, requestId?, expectedOn?, paymentTerms?, note?, discount?, items? |
| POST | `/purchase/orders/decide` | purchase.approve | id, action |
| POST | `/purchase/receive` | purchase.receive | orderId, note?, items? |
| POST | `/purchase/orders/close` | purchase.approve | id |
| GET | `/stock/alerts` | inventory.view | – |

## Customers, offers, messages and staff

| | Address `/api/erp…` | Permission | Input |
| --- | --- | --- | --- |
| GET | `/customers` | customers.view | q?, page?, segment?, sort? |
| GET | `/customers/details` | customers.view | id |
| POST | `/customers` | customers.manage | id?, name, phone?, email?, address?, birthday, anniversary, customerType?, notes?, preferences?, marketingConsent?, referredByCode? |
| POST | `/customers/points` | customers.manage | id, points, reason, requestId |
| POST | `/customers/referral` | customers.view | id |
| GET | `/feedback` | customers.view | q?, page?, status?, low? |
| POST | `/feedback/handle` | customers.manage | id, status, resolution? |
| GET | `/coupons` | any staff | q?, page?, all? |
| POST | `/coupons` | offers.manage | id?, code, title, text?, kind?, percent?, amount?, maxDiscount?, minSubtotal?, firstOrderOnly?, weekendOnly?, birthdayOnly?, anniversaryOnly?, validFrom?, validTo?, startTime?, endTime?, usageLimit?, perCustomerLimit?, isPublic?, isActive? |
| POST | `/coupons/remove` | offers.manage | id |
| GET | `/campaigns` | messages.view | q?, page?, all? |
| POST | `/campaigns` | messages.send | id?, title, template, audience |
| GET | `/campaigns/audience` | messages.view | audience |
| POST | `/campaigns/send` | messages.send | id |
| GET | `/messages/log` | messages.view | q?, page?, status? |
| POST | `/messages/retry` | messages.send | id |
| GET | `/employees` | staff.view | q?, page?, department?, status?, all? |
| GET | `/employees/names` | any staff | – |
| POST | `/employees` | staff.manage | id?, employeeCode?, name, phone?, email?, address?, department, designation?, joiningDate?, salary?, status?, emergencyContact?, weeklyOff? |
| POST | `/employees/login` | staff.manage | id, username, password?, roleId?, allBranches? |
| GET | `/me` | any staff | – |
| POST | `/me/password` | any staff | current, next |
| POST | `/me/device` | any staff | token (phone for notifications) |
| POST | `/me/device/remove` | any staff | token |
| POST | `/me/clock` | any staff | action |
| GET | `/shifts` | staff.view | q?, page?, all? |
| POST | `/shifts` | attendance.manage | id?, name, startTime, endTime, isActive? |
| POST | `/shifts/remove` | attendance.manage | id |
| GET | `/roster` | staff.view | from |
| POST | `/roster` | attendance.manage | employeeId, day, shiftId? |
| POST | `/attendance` | attendance.manage | employeeId, day, status, checkIn?, checkOut?, note? |
| GET | `/leave` | any staff | q?, page?, status? |
| POST | `/leave` | any staff | employeeId?, fromDay, toDay, kind, reason? |
| POST | `/leave/decide` | attendance.manage | id, approve |
| GET | `/staff/performance` | staff.view | from, to |
| GET | `/roles` | any staff | – |
| POST | `/roles` | roles.manage | id?, name, permissions |

## Money, reports, dashboard and settings

| | Address `/api/erp…` | Permission | Input |
| --- | --- | --- | --- |
| POST | `/orders/refund` | payments.refund | refundId, done |
| POST | `/orders/refund/settle` | payments.refund | refundId, done |
| GET | `/orders/invoice.pdf` | register.use | – |
| GET | `/registers` | any staff | q?, page?, all? |
| POST | `/registers` | settings.manage | id?, name, isActive? |
| POST | `/registers/remove` | settings.manage | id |
| GET | `/register` | register.use | – |
| POST | `/register/open` | register.use | registerId, openingCash |
| POST | `/register/move` | register.use | sessionId, type, amount, reason |
| POST | `/register/close` | register.use | sessionId, countedCash, note? |
| GET | `/register/history` | register.use | q?, page? |
| GET | `/expenses` | expenses.view | q?, page?, status?, category?, from?, to? |
| POST | `/expenses` | expenses.manage | id?, category, spentOn, amount, method, vendor?, note?, repeats? |
| POST | `/expenses/decide` | expenses.approve | id, approve |
| POST | `/expenses/attachment` | expenses.manage | id |
| GET | `/parties` | events.manage | q?, page?, status? |
| GET | `/parties/details` | events.manage | id |
| POST | `/parties` | events.manage | id?, customerName, phone?, email?, eventType, eventDate, startTime?, guests, venue?, menu?, perPerson?, decoration?, otherCharges?, discount?, taxRate?, note? |
| POST | `/parties/status` | events.manage | id, status |
| POST | `/parties/invoice` | events.manage | id |
| POST | `/parties/pay` | events.manage | id, amount, method, reference? |
| POST | `/parties/remind` | events.manage | id |
| GET | `/parties/document.pdf` | dashboard.view | from, to |
| GET | `/dashboard` | dashboard.view | from, to |
| GET | `/reports` | reports.view | – |
| GET | `/reports/run` | reports.view | from, to |
| GET | `/reports/branches` | reports.view | from, to |
| GET | `/alerts` | any staff | – |
| GET | `/settings` | settings.manage | – |
| POST | `/settings` | settings.manage | key, value |
| GET | `/branches` | any staff | q?, page?, all? |
| POST | `/branches` | branches.manage | id?, name, code, address?, phone?, isActive? |
| GET | `/audit` | audit.view | q?, page?, from?, to? |

### More about some of them

- `/orders/pay`: `payments` is a list of `{ method: cash, upi, card or aggregator, amount, tip?, reference? }`. Several entries make a split payment. Cash is counted in the open cash register, if there is one.
- `/orders/create`: `items` is a list of `{ id, quantity, options: [{ group, choice }], note }`. `billId` adds the dishes to an open order.
- `/reports/run`: `name` is one of the keys that `/reports` lists, `format` is `json`, `xlsx` or `pdf`.
- `/settings` (POST): `key` is `profile`, `tax`, `billing`, `kitchen`, `stock`, `booking`, `delivery`, `loyalty` or `messages`, `value` holds the fields of that part.
- `/expenses/attachment` takes a form with `id` and the photo as `image`.

## Timer

`GET /api/erp/jobs` with the header `Authorization: Bearer <CRON_SECRET>` runs what is due: message retries, booking reminders, repeating expenses, stock alert, daily report. Running it more often does no harm.

## Website and guests

| | Address | Who | What for |
| --- | --- | --- | --- |
| GET | `/api/dine/table/:token` | everyone | Menu, open bill and status of a table. The token comes from the QR code. |
| POST | `/api/dine/order` | everyone | Order from the table: token, items, note, phone, requestId |
| POST | `/api/dine/call-waiter` | everyone | token, reason `help` or `bill` |
| POST | `/api/dine/pay` | everyone | Start a Razorpay payment: token, ways, tip |
| POST | `/api/dine/pay/verify` | everyone | Check the signature of that payment |
| GET | `/api/dine/receipt/:receiptToken` | everyone | Receipt |
| POST | `/api/dine/rate` | everyone | receiptToken, rating 1–5, foodRating?, serviceRating?, comment? |
| POST | `/api/dine/webhook/razorpay` | everyone | Checked by signature (`RAZORPAY_WEBHOOK_SECRET`) |
| GET | `/api/dine/webhook/whatsapp` | everyone | Delivery reports and ratings, checked by signature (`WA_APP_SECRET`) |
| POST | `/api/dine/webhook/whatsapp` | everyone | Delivery reports and ratings, checked by signature (`WA_APP_SECRET`) |
| GET | `/api/dine/kitchen` | "kitchen.view" | Get kitchen |
| POST | `/api/dine/order/status` | "kitchen.update", "tables.service", "orders.cancel" | Update dine order |
| POST | `/api/dine/call/done` | "tables.service", "kitchen.update" | Finish call |
| POST | `/api/dine/bill/cash` | "payments.take" | Pay in cash |
| GET | `/api/dine/dashboard` | "dashboard.view" | Get dashboard |
| GET | `/api/dine/qr` | "tables.manage" | Get qr tables |
| POST | `/api/dine/qr/reset` | "tables.manage" | Reset qr |
| POST | `/api/food/add` | "menu.manage" | Add food |
| GET | `/api/food/list` | everyone | List food |
| GET | `/api/food/available` | everyone | List available food |
| POST | `/api/food/remove` | "menu.manage" | Remove food |
| POST | `/api/food/status` | "menu.manage" | Update food status |
| POST | `/api/food/update` | "menu.manage" | Update food details |
| GET | `/api/order/offers` | everyone | Get offers |
| POST | `/api/order/quote` | everyone | Price of a cart with coupon and points |
| POST | `/api/order/place-cod` | signed-in customer | Order, pay on delivery |
| GET | `/api/order/razorpay-key` | everyone | Get key |
| POST | `/api/order/create-razorpay` | signed-in customer | Order, pay online |
| POST | `/api/order/verify-razorpay` | everyone | Check the signature of that payment |
| POST | `/api/order/userorders` | signed-in customer | User order |
| GET | `/api/order/mine/:orderId` | signed-in customer | Get my order |
| GET | `/api/order/list` | "orders.view" | List order |
| GET | `/api/order/unseen` | any staff | Count unseen orders |
| POST | `/api/order/status` | "delivery.manage" | Update status |
| POST | `/api/booking/create` | everyone | Create booking |
| GET | `/api/booking/list` | "reservations.view" | List bookings |
| POST | `/api/booking/status` | "reservations.manage" | Update booking status |
| POST | `/api/booking/delete` | "reservations.manage" | Delete booking |
| POST | `/api/booking/user-bookings` | everyone | Get user bookings |
| POST | `/api/booking/cancel` | everyone | Cancel user booking |
| GET | `/api/booking/payment/key` | everyone | Get razorpay key |
| POST | `/api/booking/payment/create` | everyone | Create pre order payment |
| POST | `/api/booking/payment/verify` | everyone | Verify pre order payment |
| POST | `/api/table/add` | "tables.manage" | Add table |
| GET | `/api/table/list` | "tables.view" | List tables |
| POST | `/api/table/status` | "tables.service" | Update table status |
| POST | `/api/table/update` | "tables.manage" | Update table |
| POST | `/api/table/toggle` | "tables.manage" | Toggle table active |
| POST | `/api/table/delete` | "tables.manage" | Delete table |
| GET | `/api/table/available` | everyone | Get available tables |
| GET | `/api/table/:tableId` | everyone | Get table |
| POST | `/api/cart/add` | signed-in customer | Add to cart |
| GET | `/api/cart/list` | signed-in customer | Get cart |
| POST | `/api/cart/remove` | signed-in customer | Remove from cart |
| POST | `/api/cart/delete` | signed-in customer | Delete from cart |
| POST | `/api/cart/merge` | signed-in customer | Merge cart |
| POST | `/api/user/register` | everyone | New customer account |
| POST | `/api/user/login` | everyone | Sign in |
| GET | `/api/user/profile` | signed-in customer | Get user profile |
| POST | `/api/user/profile` | signed-in customer | Update user profile |
| GET | `/api/user/loyalty` | signed-in customer | Get user loyalty |
| POST | `/api/user/device` | signed-in customer | Send news about own orders to this phone (`token` from Expo). Answers `on: false` until migration 008 has run |
| POST | `/api/user/device/remove` | signed-in customer | Stop sending to this phone |
| POST | `/api/message/add` | everyone | Add message |
| GET | `/api/message/list` | "messages.view" | List messages |
| GET | `/api/message/count` | any staff | Count new messages |
| POST | `/api/message/status` | "messages.view" | Set message status |
| POST | `/api/admin/login` | everyone | Admin login |
| GET | `/api/admin/search` | "orders.view" | Search |
