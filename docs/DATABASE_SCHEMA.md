# Database

Supabase Postgres, schema `coterie` only: 54 tables, 183 row level security rules. Nothing in `public` or `auth` is read or changed.

## Principles

- **Money** is `numeric`, never floating point. **Time** is `timestamptz` in UTC, shown in Asia/Kolkata.
- **History stays.** `audit_logs`, `order_events` and `stock_movements` can only be added to; the database refuses changes. Payments, bills and tickets cannot be deleted by the website's login. Things no longer used are switched off (`is_active`).
- **Old bills never change.** Dish name, price and tax rate are copied into `order_items`; restaurant name, address and GSTIN into the invoice.
- **The database guards the rules that must hold** even when two people press at the same moment: one open bill for a table, one open session for a register, no overlapping bookings, no refund above the payment, no double points, no double stock deduction, unique order and invoice numbers.

## Row level security

Every table has it. The website uses its own login, `coterie_app`, which can only reach this schema. For each staff request the server sets branch, person and permissions inside the transaction, and the rules check them again:

- `branch`: only rows of that branch.
- `may_read`, `may_add`, `may_change`, `may_delete`: only with the permission shown below.

Requests of guests and timed jobs run without a staff member. For those the server code is the check: QR token, receipt token or customer login.

| Table | Reading needs | Changing needs |
| --- | --- | --- |
| `audit_logs` | audit.view | nobody (only added by the server) |
| `branches` | signed-in staff | branches.manage |
| `campaigns` | messages.view | messages.send |
| `cash_movements` | register.use | register.use |
| `coupons` | signed-in staff | offers.manage |
| `dine_payments` | orders.view | payments.take |
| `employees` | signed-in staff | staff.manage |
| `expenses` | expenses.view | expenses.manage |
| `inventory_items` | inventory.view | inventory.manage |
| `party_bookings` | events.manage | events.manage |
| `party_payments` | events.manage | events.manage |
| `purchase_orders` | purchase.view | purchase.order |
| `recipe_ingredients` | recipes.view | recipes.manage |
| `recipes` | recipes.view | recipes.manage |
| `refunds` | orders.view | payments.refund |
| `register_sessions` | register.use | register.use |
| `role_permissions` | signed-in staff | roles.manage |
| `roles` | signed-in staff | roles.manage |
| `settings` | signed-in staff | settings.manage |
| `stock_batches` | inventory.view | inventory.manage |
| `stock_movements` | inventory.view | inventory.manage |
| `supplier_invoices` | purchase.view | suppliers.pay |
| `supplier_payments` | purchase.view | suppliers.pay |
| `suppliers` | purchase.view | suppliers.manage |

## Migrations

In `website-next/src/server/db/migrations`, run in this order. Each has a `.rollback.sql`.

| File | What it does |
| --- | --- |
| `001_desserts_spelling` | Corrects one category name |
| `002_foundation` | Branches, roles, staff, settings, activity log, numbering |
| `003_orders_billing` | Makes QR tables, website orders and counter orders one order system. Fills it from the existing orders |
| `004_inventory_purchase` | Stock, recipes, suppliers, purchase |
| `005_people_money` | Points, feedback, shifts, attendance, leave, expenses |
| `006_messages_events` | Campaigns, message log, party bookings |
| `007_access_rules` | Row level security and rights |

`npm run db:upgrade` joins them into one file for a database in use. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Tables

`→` points to another table, `?` means it can be empty. `branch_id` is on every business table and not repeated.

### Organisation and access

**`restaurants`**. The company  
`id` text, `name` text, `created_at` timestamptz

**`branches`**. Its branches; `code` starts the order numbers  
`id` text, `restaurant_id` → restaurants, `name` text, `code` text, `address` text, `phone` text, `is_active` boolean, `created_at` timestamptz

**`roles`**. Roles  
`id` text, `name` text, `is_system` boolean

**`role_permissions`**. What each role may do  
`role_id` → roles, `permission` text

**`employees`**. Staff, with their login (scrambled password) and role  
`id` text, `employee_code` text, `name` text, `phone` text, `email` text, `address` text, `department` text, `designation` text, `joining_date`? date, `salary`? numeric(12,2), `status` text, `emergency_contact` text, `weekly_off`? integer, `username`? text, `password`? text, `role_id`? → roles, `all_branches` boolean, `session_version` integer, `last_login_at`? timestamptz, `created_at` timestamptz, `updated_at` timestamptz, `created_by`? text

**`settings`**. One row for each part of Settings and branch  
`key` text, `value` jsonb, `updated_at` timestamptz, `updated_by`? text

**`audit_logs`**. Who did what. Rows can only be added  
`id` bigint, `staff_id`? text, `staff_name` text, `action` text, `entity` text, `entity_id` text, `details` jsonb, `created_at` timestamptz

**`idempotency_keys`**. Answers of requests that were already saved  
`key` text, `response`? jsonb, `created_at` timestamptz

**`counters`**. Last used order, ticket, invoice and purchase numbers  
`name` text, `value` bigint

**`job_runs`**. Timed jobs that already ran  
`id` text, `ran_at` timestamptz

### Menu and tables

**`foods`**. Dishes. `branch_id` empty = every branch, `options` = sizes and extras  
`id` text, `name` text, `description` text, `price` numeric(10,2), `image` text, `category` text, `status` text, `rating` numeric(3,2), `reviews` integer, `delivery_time` text, `is_veg` boolean, `is_bestseller` boolean, `marked_new` boolean, `offer` text, `spice` text, `allergens` text[], `prep_mins` integer, `stock`? integer, `created_at` timestamptz, `station_id`? → kitchen_stations, `tax_rate`? numeric(5,2), `hsn_code` text, `options` jsonb

**`kitchen_stations`**. Stations and the categories they cook  
`id` text, `name` text, `categories` text[], `sort` integer, `is_active` boolean, `created_at` timestamptz

**`dining_tables`**. Tables with floor, place on the plan, waiter and QR token  
`id` text, `table_number` text, `table_name` text, `capacity` integer, `location` text, `status` text, `features` text[], `min_booking_hours` numeric(5,2), `price_per_hour` numeric(10,2), `image` text, `description` text, `qr_token`? text, `is_active` boolean, `created_at` timestamptz, `floor` text, `section` text, `table_type` text, `pos_x` integer, `pos_y` integer, `waiter_id`? → employees, `merged_into`? → dining_tables

**`bookings`**. Reservations  
`id` text, `name` text, `email` text, `phone` text, `date` timestamptz, `time` text, `guests` text, `table_id`? → dining_tables, `table_number` text, `table_name` text, `occasion` text, `special_requests` text, `status` text, `pre_ordered_items` jsonb, `pre_order_total` numeric(10,2), `has_pre_order` boolean, `pre_order_payment` boolean, `payment_id` text, `razorpay_order_id` text, `payment_status` text, `created_at` timestamptz, `customer_id`? → customers, `starts_at`? timestamptz, `ends_at`? timestamptz, `source` text, `advance_paid` numeric(10,2), `advance_method` text, `seated_at`? timestamptz, `bill_id`? → dine_bills, `reminded_at`? timestamptz

**`waiter_calls`**. Guests who need help or the bill  
`id` text, `table_id`? → dining_tables, `table_number` text, `status` text, `created_at` timestamptz, `reason` text

### Orders and money

**`dine_bills`**. **The order and its bill**, for every channel  
`id` text, `table_id`? → dining_tables, `table_number` text, `status` text, `phone` text, `receipt_token` text, `paid_at`? timestamptz, `rating_due_at`? timestamptz, `rating_asked_at`? timestamptz, `rating`? integer, `comment` text, `rated_at`? timestamptz, `created_at` timestamptz, `order_number`? text, `channel` text, `order_type` text, `stage` text, `customer_id`? → customers, `customer_name` text, `waiter_id`? → employees, `guests`? integer, `note` text, `discount_percent` numeric(5,2), `discount_flat` numeric(10,2), `discount_reason` text, `discount_by`? text, `coupon_id`? → coupons, `coupon_code` text, `coupon_discount` numeric(10,2), `points_redeemed` integer, `points_discount` numeric(10,2), `service_percent` numeric(5,2), `delivery_charge` numeric(10,2), `prices_include_tax` boolean, `subtotal` numeric(12,2), `discount` numeric(12,2), `service_charge` numeric(12,2), `taxable` numeric(12,2), `tax` numeric(12,2), `tax_lines` jsonb, `round_off` numeric(5,2), `total` numeric(12,2), `invoice_number`? text, `invoiced_at`? timestamptz, `invoice_details`? jsonb, `external_ref` text, `web_order_id`? → orders, `delivery_address`? jsonb, `delivery_staff_id`? → employees, `picked_up_at`? timestamptz, `delivered_at`? timestamptz, `cancel_reason` text, `merged_into`? → dine_bills, `completed_at`? timestamptz, `created_by`? text, `updated_at` timestamptz

**`dine_orders`**. Kitchen tickets (KOT) of an order  
`id` text, `bill_id` → dine_bills, `table_id`? → dining_tables, `table_number` text, `items` jsonb, `note` text, `total` numeric(10,2), `status` text, `ready_in_minutes` integer, `request_id` text, `created_at` timestamptz, `kot_number` text, `source` text, `priority` boolean, `waiter_name` text, `accepted_at`? timestamptz, `ready_at`? timestamptz, `served_at`? timestamptz, `created_by`? text

**`order_items`**. Dishes with the price and tax rate of that moment, and their cooking status  
`id` text, `bill_id` → dine_bills, `ticket_id` → dine_orders, `food_id`? text, `name` text, `category` text, `station_id`? → kitchen_stations, `quantity` integer, `unit_price` numeric(10,2), `options` jsonb, `note` text, `tax_rate` numeric(5,2), `prep_mins` integer, `status` text, `cancel_reason` text, `cancelled_by`? text, `accepted_at`? timestamptz, `cooking_at`? timestamptz, `ready_at`? timestamptz, `served_at`? timestamptz, `stock_used_at`? timestamptz, `unit_cost`? numeric(12,4), `created_at` timestamptz

**`order_events`**. History of an order. Rows can only be added  
`id` bigint, `bill_id` → dine_bills, `type` text, `details` text, `staff_id`? text, `staff_name` text, `created_at` timestamptz

**`dine_payments`**. Payments  
`id` text, `bill_id` → dine_bills, `amount` numeric(10,2), `tip` numeric(10,2), `method` text, `status` text, `phone` text, `razorpay_order_id`? text, `payment_id` text, `paid_at`? timestamptz, `created_at` timestamptz, `reference` text, `session_id`? → register_sessions, `created_by`? text

**`refunds`**. Refunds, always tied to a payment  
`id` text, `payment_id` → dine_payments, `bill_id` → dine_bills, `amount` numeric(10,2), `method` text, `reason` text, `status` text, `razorpay_refund_id`? text, `session_id`? → register_sessions, `created_by`? text, `created_at` timestamptz

**`coupons`**. Coupons and automatic offers  
`id` text, `code` text, `title` text, `text` text, `kind` text, `percent`? numeric(5,2), `amount`? numeric(10,2), `max_discount`? numeric(10,2), `min_subtotal` numeric(10,2), `first_order_only` boolean, `weekend_only` boolean, `birthday_only` boolean, `anniversary_only` boolean, `valid_from`? date, `valid_to`? date, `start_time`? time without time zone, `end_time`? time without time zone, `usage_limit`? integer, `per_customer_limit`? integer, `is_public` boolean, `is_active` boolean, `created_at` timestamptz

**`cash_registers`**. Cash drawers  
`id` text, `name` text, `is_active` boolean, `created_at` timestamptz

**`register_sessions`**. From opening to closing a drawer  
`id` text, `register_id` → cash_registers, `cashier_id`? → employees, `cashier_name` text, `status` text, `opening_cash` numeric(12,2), `expected_cash`? numeric(12,2), `counted_cash`? numeric(12,2), `difference`? numeric(12,2), `note` text, `summary` jsonb, `opened_at` timestamptz, `closed_at`? timestamptz

**`cash_movements`**. Cash put in, taken out or spent  
`id` text, `session_id` → register_sessions, `type` text, `amount` numeric(12,2), `reason` text, `expense_id`? → expenses, `created_by`? text, `created_at` timestamptz

**`orders`**. Orders of website customers, linked by `dine_bills.web_order_id`  
`id` text, `user_id` text, `items` jsonb, `subtotal` numeric(10,2), `discount` numeric(10,2), `coupon_code` text, `points_redeemed` integer, `amount` numeric(10,2), `note` text, `address` jsonb, `status` text, `date` timestamptz, `payment` boolean, `payment_method` text, `payment_id` text, `razorpay_order_id` text, `tax` numeric(10,2), `delivery_charge` numeric(10,2)

### Stock and purchase

**`inventory_items`**. Ingredients, stock and average cost  
`id` text, `name` text, `sku` text, `category` text, `description` text, `unit` text, `purchase_unit` text, `units_per_purchase` numeric(12,3), `min_stock` numeric(14,3), `max_stock`? numeric(14,3), `reorder_level` numeric(14,3), `current_stock` numeric(14,3), `unit_cost` numeric(14,5), `supplier_id`? → suppliers, `location_id`? → storage_locations, `is_active` boolean, `created_at` timestamptz, `created_by`? text

**`storage_locations`**. Fridge, store …  
`id` text, `name` text, `is_active` boolean, `created_at` timestamptz

**`stock_batches`**. What is left of each delivery, with expiry date  
`id` text, `item_id` → inventory_items, `location_id`? → storage_locations, `batch_no` text, `expiry_date`? date, `quantity` numeric(14,3), `unit_cost` numeric(14,5), `received_at` timestamptz

**`stock_movements`**. Stock ledger. Rows can only be added  
`id` bigint, `item_id` → inventory_items, `type` text, `quantity` numeric(14,3), `balance_after` numeric(14,3), `unit_cost` numeric(14,5), `batch_id`? → stock_batches, `location_id`? → storage_locations, `reason` text, `ref_type` text, `ref_id` text, `staff_id`? text, `staff_name` text, `created_at` timestamptz

**`recipes`**. Recipe versions; one is active for each dish  
`id` text, `food_id` → foods, `version` integer, `portions` integer, `instructions` text, `prep_mins`? integer, `is_active` boolean, `created_at` timestamptz, `created_by`? text

**`recipe_ingredients`**. Amounts  
`recipe_id` → recipes, `item_id` → inventory_items, `quantity` numeric(14,3)

**`suppliers`**. Suppliers  
`id` text, `name` text, `company` text, `contact_person` text, `phone` text, `email` text, `address` text, `gstin` text, `category` text, `payment_days` integer, `opening_balance` numeric(12,2), `is_active` boolean, `created_at` timestamptz, `created_by`? text

**`purchase_requests`**. Requests  
`id` text, `number` text, `needed_by`? date, `reason` text, `status` text, `requested_by`? text, `requested_name` text, `decided_by`? text, `decided_at`? timestamptz, `decision_note` text, `created_at` timestamptz

**`purchase_request_items`**  
`request_id` → purchase_requests, `item_id` → inventory_items, `quantity` numeric(14,3)

**`purchase_orders`**. Purchase orders  
`id` text, `number` text, `supplier_id` → suppliers, `request_id`? → purchase_requests, `expected_on`? date, `payment_terms` text, `note` text, `status` text, `subtotal` numeric(12,2), `discount` numeric(12,2), `tax` numeric(12,2), `total` numeric(12,2), `approved_by`? text, `approved_at`? timestamptz, `created_by`? text, `created_at` timestamptz

**`purchase_order_items`**  
`id` text, `order_id` → purchase_orders, `item_id` → inventory_items, `quantity` numeric(14,3), `rate` numeric(12,2), `tax_rate` numeric(5,2), `accepted` numeric(14,3)

**`goods_receipts`**. Deliveries (GRN)  
`id` text, `number` text, `order_id` → purchase_orders, `supplier_id` → suppliers, `note` text, `created_by`? text, `created_at` timestamptz

**`goods_receipt_items`**. Accepted, sent back, damaged  
`id` text, `receipt_id` → goods_receipts, `order_item_id` → purchase_order_items, `item_id` → inventory_items, `received` numeric(14,3), `accepted` numeric(14,3), `rejected` numeric(14,3), `damaged` numeric(14,3), `batch_no` text, `expiry_date`? date

**`supplier_invoices`**  
`id` text, `supplier_id` → suppliers, `order_id`? → purchase_orders, `invoice_number` text, `invoice_date` date, `due_date`? date, `amount` numeric(12,2), `tax` numeric(12,2), `created_by`? text, `created_at` timestamptz

**`supplier_payments`**  
`id` text, `supplier_id` → suppliers, `invoice_id`? → supplier_invoices, `amount` numeric(12,2), `method` text, `reference` text, `paid_on` date, `created_by`? text, `created_at` timestamptz

### Guests

**`customers`**. Customers, with or without a website account  
`id` text, `name` text, `email`? text, `password`? text, `cart_data` jsonb, `birthday`? text, `created_at` timestamptz, `phone` text, `address` text, `anniversary`? text, `customer_type` text, `notes` text, `preferences` text, `marketing_consent` boolean, `consent_at`? timestamptz, `referral_code`? text, `referred_by`? → customers, `updated_at` timestamptz

**`loyalty_transactions`**. Points ledger  
`id` bigint, `customer_id` → customers, `type` text, `points` integer, `source` text, `note` text, `created_by`? text, `created_at` timestamptz

**`feedback`**. Ratings and complaints  
`id` text, `bill_id`? → dine_bills, `customer_id`? → customers, `customer_name` text, `phone` text, `rating` integer, `food_rating`? integer, `service_rating`? integer, `comment` text, `status` text, `resolution` text, `handled_by`? → employees, `resolved_at`? timestamptz, `created_at` timestamptz

**`campaigns`**. WhatsApp campaigns  
`id` text, `title` text, `template` text, `audience` text, `status` text, `recipients` integer, `sent_at`? timestamptz, `created_by`? text, `created_at` timestamptz

**`message_logs`**. Every WhatsApp message, its status and retries  
`id` text, `phone` text, `kind` text, `payload` jsonb, `campaign_id`? → campaigns, `status` text, `error` text, `attempts` integer, `retry_at`? timestamptz, `wa_id`? text, `created_at` timestamptz, `updated_at` timestamptz

**`messages`**. Enquiries from the website  
`id` text, `type` text, `name` text, `phone` text, `email` text, `subject` text, `message` text, `event_date` text, `guests`? integer, `status` text, `created_at` timestamptz

**`party_bookings`**. Events, quotations and invoices  
`id` text, `number` text, `customer_id`? → customers, `customer_name` text, `phone` text, `email` text, `event_type` text, `event_date` date, `start_time`? time without time zone, `guests` integer, `venue` text, `menu` text, `per_person` numeric(10,2), `decoration` numeric(12,2), `other_charges` numeric(12,2), `discount` numeric(12,2), `tax_rate` numeric(5,2), `total` numeric(12,2), `status` text, `invoice_number`? text, `note` text, `created_by`? text, `created_at` timestamptz

**`party_payments`**  
`id` text, `party_id` → party_bookings, `amount` numeric(12,2), `method` text, `reference` text, `session_id`? → register_sessions, `created_by`? text, `created_at` timestamptz

### Staff and costs

**`shifts`**  
`id` text, `name` text, `start_time` time without time zone, `end_time` time without time zone, `is_active` boolean

**`roster`**. Who works when  
`id` text, `employee_id` → employees, `shift_id` → shifts, `day` date

**`attendance`**  
`id` text, `employee_id` → employees, `day` date, `status` text, `check_in`? timestamptz, `check_out`? timestamptz, `note` text

**`leave_requests`**  
`id` text, `employee_id` → employees, `from_day` date, `to_day` date, `kind` text, `reason` text, `status` text, `decided_by`? text, `created_at` timestamptz

**`expenses`**  
`id` text, `category` text, `spent_on` date, `amount` numeric(12,2), `method` text, `vendor` text, `note` text, `attachment` text, `status` text, `repeats` text, `repeated_from`? → expenses, `session_id`? → register_sessions, `decided_by`? text, `decided_at`? timestamptz, `created_by`? text, `created_at` timestamptz
