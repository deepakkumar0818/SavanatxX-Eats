-- Back to QR orders, website orders and bookings as they were. Money that was received stays recorded as online or cash.
drop trigger check_booking on coterie.bookings;
drop trigger number_ticket on coterie.dine_orders;
drop trigger number_order on coterie.dine_bills;
drop trigger touch on coterie.dine_bills;
drop trigger touch on coterie.customers;
drop table coterie.refunds, coterie.order_events, coterie.order_items, coterie.cash_movements;

-- What the old version cannot hold is turned into the nearest thing it knows
update coterie.bookings set bill_id = null;
delete from coterie.dine_payments p using coterie.dine_bills b where b.id = p.bill_id and b.web_order_id is not null;
delete from coterie.dine_orders k using coterie.dine_bills b where b.id = k.bill_id and b.web_order_id is not null;
delete from coterie.dine_bills where web_order_id is not null;  -- the order itself is in coterie.orders
update coterie.dine_payments set method = 'online' where method not in ('online', 'cash');
update coterie.dine_orders set status = 'New' where status = 'Accepted';
update coterie.bookings set status = case status when 'Seated' then 'Confirmed' else 'Cancelled' end where status in ('Seated', 'No Show');
update coterie.dining_tables set status = 'available' where status = 'cleaning';
update coterie.dining_tables t set table_number = b.code || '-' || t.table_number from coterie.branches b where b.id = t.branch_id and b.id <> 'main';
delete from coterie.customers where email is null or password is null;  -- added by staff, without a website account

alter table coterie.messages drop column branch_id;
alter table coterie.waiter_calls drop column branch_id, drop column reason;
alter table coterie.bookings
    drop column branch_id, drop column customer_id, drop column starts_at, drop column ends_at, drop column source, drop column advance_paid,
    drop column advance_method, drop column seated_at, drop column bill_id, drop column reminded_at,
    drop constraint bookings_status_check,
    add constraint bookings_status_check check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled'));
alter table coterie.dine_payments
    drop column branch_id, drop column reference, drop column session_id, drop column created_by,
    drop constraint dine_payments_method_check,
    add constraint dine_payments_method_check check (method in ('online', 'cash'));
alter table coterie.dine_orders
    drop column branch_id, drop column kot_number, drop column source, drop column priority, drop column waiter_name, drop column accepted_at,
    drop column ready_at, drop column served_at, drop column created_by,
    drop constraint dine_orders_status_check,
    add constraint dine_orders_status_check check (status in ('New', 'Cooking', 'Ready', 'Served', 'Cancelled'));
alter table coterie.dine_bills
    drop column branch_id, drop column order_number, drop column channel, drop column order_type, drop column stage, drop column customer_id,
    drop column customer_name, drop column waiter_id, drop column guests, drop column note, drop column discount_percent, drop column discount_flat,
    drop column discount_reason, drop column discount_by, drop column coupon_id, drop column coupon_code, drop column coupon_discount,
    drop column points_redeemed, drop column points_discount, drop column service_percent, drop column delivery_charge,
    drop column prices_include_tax, drop column subtotal, drop column discount, drop column service_charge, drop column taxable, drop column tax,
    drop column tax_lines, drop column round_off, drop column total, drop column invoice_number, drop column invoiced_at,
    drop column invoice_details, drop column external_ref, drop column web_order_id, drop column delivery_address, drop column delivery_staff_id,
    drop column picked_up_at, drop column delivered_at, drop column cancel_reason, drop column merged_into, drop column completed_at,
    drop column created_by, drop column updated_at,
    alter column receipt_token drop default;
drop table coterie.register_sessions, coterie.cash_registers;
alter table coterie.orders drop column branch_id, drop column tax, drop column delivery_charge;
drop table coterie.coupons;
alter table coterie.customers
    drop column phone, drop column address, drop column anniversary, drop column customer_type, drop column notes, drop column preferences,
    drop column marketing_consent, drop column consent_at, drop column referral_code, drop column referred_by, drop column updated_at,
    alter column email set not null, alter column password set not null;
alter table coterie.foods drop column branch_id, drop column station_id, drop column tax_rate, drop column hsn_code, drop column options;
drop table coterie.kitchen_stations;
alter table coterie.dining_tables
    drop column branch_id, drop column floor, drop column section, drop column table_type, drop column pos_x, drop column pos_y,
    drop column waiter_id, drop column merged_into,
    drop constraint dining_tables_status_check,
    add constraint dining_tables_status_check check (status in ('available', 'occupied', 'reserved', 'maintenance')),
    add constraint dining_tables_table_number_key unique (table_number);
drop function coterie.check_refund(), coterie.check_booking(), coterie.number_order(), coterie.number_ticket();
