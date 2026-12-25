# Modules

What each part does, where it is, and the rules behind it. The staff guide at `/admin/help` explains the daily work.

## Service

**Dashboard** (`/admin/dashboard`). Sales, discounts, refunds, GST, food cost, expenses and profit for any period; tables, kitchen, low stock and people at work right now. Money figures need the permission `reports.view`. Food cost only covers dishes with a recipe and says how many that is. `/admin/live` is the older page with open tables and dish stock.

**New order, POS** (`/admin/pos`). Dine-in, takeaway and delivery; counter, phone, Swiggy and Zomato (typed in by staff). Sizes, extras, notes, urgent orders, kitchen ticket for the printer.

**Orders and bills** (`/admin/orders`). Discount in percent or rupees, coupon, points, service and delivery charge, part payments, several payment methods, equal split, split by dishes, moving and merging tables, invoice as PDF, refund, history of the order.
- A discount above the limit in Settings needs a manager's login.
- After the invoice, dishes and discounts are fixed.
- A paid order can only be cancelled after the money was given back.

**Kitchen** (`/admin/kitchen`). New, Cooking, Ready, for a whole ticket or one dish. Stations, late orders, sound, calls from tables. Ingredients leave the stock when cooking starts, or when the dish is ready (Settings).

**Tables** (`/admin/floor`). List and floor plan, waiter, joining tables, floor and section. A paid table is marked for cleaning and becomes free when staff say so.

**Reservations** (`/admin/bookings`). Calendar, phone and walk-in bookings, advance, no-shows. Only free tables are offered; length and cleaning time are in Settings. Seating the guests opens their bill with everything paid or ordered before.

**Deliveries** (`/admin/delivery`). Rider, picked up, delivered, cash to collect. Riders see only their own orders.

**Cash register** (`/admin/register`). Opening cash, cash in and out, count, difference with a reason, closing report.

## Menu, stock and purchase

**Dishes** (`/admin/list`, `/admin/add`). Also sizes and extras, GST rate, kitchen station and branch.

**Recipes** (`/admin/recipes`). Ingredients for a number of portions, cost, share of the price. Every change is a new version.

**Stock** (`/admin/stock`). Ingredients, batches with expiry date, movements with reason and person, count, storage places, alerts. Stock below zero is refused unless Settings allow it. When a dish is cancelled after cooking began, its ingredients stay used until staff give them back.

**Purchase** (`/admin/purchase`). Request → approval → order → delivery in parts → supplier invoice → payment. Only accepted goods enter the stock. Nobody approves their own request. Comparison of supplier prices, on-time and refused deliveries.

## Guests

**Customers** (`/admin/customers`). Orders of every channel by phone number, favourites, groups, points, notes, consent for offers.

**Offers** (`/admin/offers`). Coupons and happy hours: percent or rupees, days, times, limits, first order, weekend, birthday, anniversary.

**Loyalty.** Points for paid orders, levels, use at the bill or in the cart, reward for inviting somebody. Every change is a row in a ledger; the same order never earns twice. Rules are in Settings.

**Feedback** (`/admin/feedback`). Stars for the visit, food and service. Three stars or less become a task. Every guest who rates gets the same Google link.

**WhatsApp** (`/admin/campaigns`). Log with status, retries, campaigns. Campaigns only reach customers who agreed.

**Party bookings** (`/admin/parties`). Enquiry, quotation, advance, invoice, reminder.

## Team and money

**Staff** (`/admin/team`, `/admin/me`). Employees, logins, 11 roles that can be changed, shifts, attendance, leave, performance.

**Expenses** (`/admin/expenses`). Approval, photo of the bill, weekly or monthly repeats.

**Reports** (`/admin/reports`). Sales, profit, GST, payments, stock, kitchen, tables, staff and more, as table, Excel and PDF. Comparison of branches.

**Settings** (`/admin/settings`), **activity log** (`/admin/activity`). Which services are connected, stations, registers, branches.

## Table pages for guests

`/t/<token>`: menu with search and veg filter, sizes, extras and wishes, order status, waiter, bill, split, tip, online payment. The cart survives a reload. The receipt has the bill, the invoice number and the rating.

## Branches

A new branch starts empty and gets its own tables, staff, stock, registers, bills and reports. People with "May see every branch" choose the branch at the top. The website sells the menu of the first branch.
