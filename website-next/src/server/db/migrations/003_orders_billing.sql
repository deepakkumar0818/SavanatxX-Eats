-- One order system for every channel, built on the tables that already serve the QR codes:
--   dine_bills = the order and its bill, dine_orders = kitchen tickets (KOT), order_items = dishes, dine_payments = payments.

alter table coterie.dining_tables
    add column branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    add column floor      text not null default 'Ground',
    add column section    text not null default '',
    add column table_type text not null default '',
    add column pos_x      integer not null default 0 check (pos_x between 0 and 100),
    add column pos_y      integer not null default 0 check (pos_y between 0 and 100),
    add column waiter_id  text references coterie.employees (id) on delete set null,
    add column merged_into text references coterie.dining_tables (id) on delete set null,
    drop constraint dining_tables_status_check,
    add constraint dining_tables_status_check check (status in ('available', 'occupied', 'reserved', 'cleaning', 'maintenance')),
    drop constraint dining_tables_table_number_key;
create unique index dining_tables_branch_number on coterie.dining_tables (branch_id, table_number);

create table coterie.kitchen_stations (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    name       text not null,
    categories text[] not null default '{}',  -- menu categories cooked here
    sort       integer not null default 0,
    is_active  boolean not null default true,
    created_at timestamptz not null default clock_timestamp(),
    unique (branch_id, name)
);

alter table coterie.foods
    add column branch_id  text references coterie.branches (id),  -- empty = every branch
    add column station_id text references coterie.kitchen_stations (id) on delete set null,
    add column tax_rate   numeric(5,2) check (tax_rate between 0 and 100),  -- empty = the rate in Settings
    add column hsn_code   text not null default '',
    -- sizes, add-ons and choices: [{"name":"Size","required":true,"max":1,"choices":[{"name":"Large","price":80}]}]
    add column options    jsonb not null default '[]';

alter table coterie.customers
    alter column email drop not null,
    alter column password drop not null,
    add column phone              text not null default '',
    add column address            text not null default '',
    add column anniversary        text check (anniversary ~ '^\d{4}-\d{2}-\d{2}$'),
    add column customer_type      text not null default 'Regular' check (customer_type in ('Regular', 'VIP', 'Corporate', 'Blocked')),
    add column notes              text not null default '',
    add column preferences        text not null default '',
    add column marketing_consent  boolean not null default false,
    add column consent_at         timestamptz,
    add column referral_code      text unique,
    add column referred_by        text references coterie.customers (id) on delete set null,
    add column updated_at         timestamptz not null default clock_timestamp();
create unique index customers_phone on coterie.customers (phone) where phone <> '';
create trigger touch before update on coterie.customers for each row execute function coterie.touch();

create table coterie.coupons (
    id                 text primary key default coterie.new_id(),
    code               text not null unique check (code ~ '^[A-Z0-9_-]{2,30}$'),
    title              text not null,
    text               text not null default '',
    kind               text not null default 'coupon' check (kind in ('coupon', 'automatic')),  -- automatic = happy hour
    percent            numeric(5,2) check (percent > 0 and percent <= 100),
    amount             numeric(10,2) check (amount > 0),
    max_discount       numeric(10,2) check (max_discount > 0),
    min_subtotal       numeric(10,2) not null default 0,
    first_order_only   boolean not null default false,
    weekend_only       boolean not null default false,
    birthday_only      boolean not null default false,
    anniversary_only   boolean not null default false,
    valid_from         date,
    valid_to           date,
    start_time         time,
    end_time           time,
    usage_limit        integer check (usage_limit > 0),
    per_customer_limit integer check (per_customer_limit > 0),
    is_public          boolean not null default true,  -- shown on the website
    is_active          boolean not null default true,
    created_at         timestamptz not null default clock_timestamp(),
    check ((percent is null) <> (amount is null))
);
-- The four coupons that were in config/offers.js
insert into coterie.coupons (code, title, text, percent, amount, min_subtotal, first_order_only, weekend_only, birthday_only, created_at) values
    ('WELCOME50', '50% off your first order', 'For new customers', 50, null, 0, true, false, false, now()),
    ('WEEKEND10', 'Weekend special: 10% off', 'Every Saturday and Sunday', 10, null, 0, false, true, false, now() + interval '1 second'),
    ('COMBO100', '₹100 off combo orders', 'On orders of ₹799 or more', null, 100, 799, false, false, false, now() + interval '2 seconds'),
    ('BIRTHDAY20', '20% off for your birthday', 'For members, 3 days before to 3 days after', 20, null, 0, false, false, true, now() + interval '3 seconds');

alter table coterie.orders
    add column branch_id       text not null default coterie.this_branch() references coterie.branches (id),
    add column tax             numeric(10,2) not null default 0,
    add column delivery_charge numeric(10,2) not null default 0;

create table coterie.cash_registers (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    name       text not null,
    is_active  boolean not null default true,
    created_at timestamptz not null default clock_timestamp(),
    unique (branch_id, name)
);
insert into coterie.cash_registers (id, branch_id, name) values ('main', 'main', 'Main counter');
create table coterie.register_sessions (
    id             text primary key default coterie.new_id(),
    branch_id      text not null default coterie.this_branch() references coterie.branches (id),
    register_id    text not null references coterie.cash_registers (id),
    cashier_id     text references coterie.employees (id),
    cashier_name   text not null default '',
    status         text not null default 'open' check (status in ('open', 'closed')),
    opening_cash   numeric(12,2) not null check (opening_cash >= 0),
    expected_cash  numeric(12,2),
    counted_cash   numeric(12,2) check (counted_cash >= 0),
    difference     numeric(12,2),
    note           text not null default '',
    summary        jsonb not null default '{}',
    opened_at      timestamptz not null default clock_timestamp(),
    closed_at      timestamptz
);
create unique index one_open_session on coterie.register_sessions (register_id) where status = 'open';
create index on coterie.register_sessions (branch_id, opened_at desc);

alter table coterie.dine_bills
    add column branch_id        text not null default coterie.this_branch() references coterie.branches (id),
    add column order_number     text,
    add column channel          text not null default 'qr' check (channel in ('qr', 'pos', 'waiter', 'website', 'phone', 'swiggy', 'zomato')),
    add column order_type       text not null default 'dine_in' check (order_type in ('dine_in', 'takeaway', 'delivery')),
    add column stage            text not null default 'Pending' check (stage in ('Pending', 'Confirmed', 'Accepted', 'Preparing',
                                    'Partially Ready', 'Ready to Serve', 'Served', 'Completed', 'Cancelled', 'Refunded')),
    add column customer_id      text references coterie.customers (id) on delete set null,
    add column customer_name    text not null default '',
    add column waiter_id        text references coterie.employees (id) on delete set null,
    add column guests           integer check (guests between 1 and 200),
    add column note             text not null default '',
    add column discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
    add column discount_flat    numeric(10,2) not null default 0 check (discount_flat >= 0),
    add column discount_reason  text not null default '',
    add column discount_by      text,
    add column coupon_id        text references coterie.coupons (id) on delete set null,
    add column coupon_code      text not null default '',
    add column coupon_discount  numeric(10,2) not null default 0,
    add column points_redeemed  integer not null default 0 check (points_redeemed >= 0),
    add column points_discount  numeric(10,2) not null default 0,
    add column service_percent  numeric(5,2) not null default 0 check (service_percent between 0 and 100),
    add column delivery_charge  numeric(10,2) not null default 0 check (delivery_charge >= 0),
    add column prices_include_tax boolean not null default false,
    -- Worked out by the server from the dishes after every change
    add column subtotal         numeric(12,2) not null default 0,
    add column discount         numeric(12,2) not null default 0,
    add column service_charge   numeric(12,2) not null default 0,
    add column taxable          numeric(12,2) not null default 0,
    add column tax              numeric(12,2) not null default 0,
    add column tax_lines        jsonb not null default '[]',  -- [{"rate":5,"taxable":100,"tax":5}]
    add column round_off        numeric(5,2) not null default 0,
    add column total            numeric(12,2) not null default 0,
    add column invoice_number   text,
    add column invoiced_at      timestamptz,
    add column invoice_details  jsonb,  -- restaurant name, address and GSTIN as they were on that day
    add column external_ref     text not null default '',  -- Swiggy or Zomato order id
    add column web_order_id     text unique references coterie.orders (id),
    add column delivery_address jsonb,
    add column delivery_staff_id text references coterie.employees (id) on delete set null,
    add column picked_up_at     timestamptz,
    add column delivered_at     timestamptz,
    add column cancel_reason    text not null default '',
    add column merged_into      text references coterie.dine_bills (id),
    add column completed_at     timestamptz,
    add column created_by       text default coterie.this_staff(),
    add column updated_at       timestamptz not null default clock_timestamp(),
    alter column receipt_token set default replace(gen_random_uuid()::text, '-', '');
create unique index dine_bills_order_number on coterie.dine_bills (order_number);
create unique index dine_bills_invoice_number on coterie.dine_bills (branch_id, invoice_number);
create index on coterie.dine_bills (branch_id, created_at desc);
create index on coterie.dine_bills (customer_id);
create index on coterie.dine_bills (branch_id, stage);
create unique index dine_bills_external on coterie.dine_bills (channel, external_ref) where external_ref <> '';

alter table coterie.dine_orders
    add column branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    add column kot_number  text not null default '',
    add column source      text not null default 'qr',
    add column priority    boolean not null default false,
    add column waiter_name text not null default '',
    add column accepted_at timestamptz,
    add column ready_at    timestamptz,
    add column served_at   timestamptz,
    add column created_by  text default coterie.this_staff(),
    drop constraint dine_orders_status_check,
    add constraint dine_orders_status_check check (status in ('New', 'Accepted', 'Cooking', 'Ready', 'Served', 'Cancelled'));

create table coterie.order_items (
    id            text primary key default coterie.new_id(),
    branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    bill_id       text not null references coterie.dine_bills (id),
    ticket_id     text not null references coterie.dine_orders (id),
    food_id       text,  -- the dish may be deleted later, its sales stay
    name          text not null,
    category      text not null default '',
    station_id    text references coterie.kitchen_stations (id) on delete set null,
    quantity      integer not null check (quantity between 1 and 500),
    unit_price    numeric(10,2) not null check (unit_price >= 0),  -- as it was when ordered, with choices
    options       jsonb not null default '[]',
    note          text not null default '',
    tax_rate      numeric(5,2) not null default 0,
    prep_mins     integer not null default 15,
    status        text not null default 'New' check (status in ('New', 'Accepted', 'Cooking', 'Ready', 'Served', 'Cancelled')),
    cancel_reason text not null default '',
    cancelled_by  text,
    accepted_at   timestamptz,
    cooking_at    timestamptz,
    ready_at      timestamptz,
    served_at     timestamptz,
    stock_used_at timestamptz,  -- set once, so ingredients are never deducted twice
    unit_cost     numeric(12,4),  -- food cost of one portion when its ingredients were used
    created_at    timestamptz not null default clock_timestamp()
);
create index on coterie.order_items (bill_id);
create index on coterie.order_items (ticket_id);
create index on coterie.order_items (branch_id, status);
create index on coterie.order_items (branch_id, created_at);
create index on coterie.order_items (food_id);

create table coterie.order_events (
    id         bigint generated always as identity primary key,
    branch_id  text not null default coterie.this_branch(),
    bill_id    text not null references coterie.dine_bills (id),
    type       text not null,
    details    text not null default '',
    staff_id   text default coterie.this_staff(),
    staff_name text not null default '',
    created_at timestamptz not null default clock_timestamp()
);
create index on coterie.order_events (bill_id, id);
create trigger no_change before update or delete on coterie.order_events for each row execute function coterie.no_change();

alter table coterie.dine_payments
    add column branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    add column reference  text not null default '',
    add column session_id text references coterie.register_sessions (id),
    add column created_by text default coterie.this_staff(),
    drop constraint dine_payments_method_check,
    add constraint dine_payments_method_check check (method in ('online', 'cash', 'upi', 'card', 'aggregator'));
create index on coterie.dine_payments (session_id);
create index on coterie.dine_payments (branch_id, paid_at);

create table coterie.refunds (
    id                 text primary key default coterie.new_id(),
    branch_id          text not null default coterie.this_branch() references coterie.branches (id),
    payment_id         text not null references coterie.dine_payments (id),
    bill_id            text not null references coterie.dine_bills (id),
    amount             numeric(10,2) not null check (amount > 0),
    method             text not null,
    reason             text not null check (reason <> ''),
    status             text not null default 'done' check (status in ('pending', 'done', 'failed')),
    razorpay_refund_id text unique,
    session_id         text references coterie.register_sessions (id),
    created_by         text default coterie.this_staff(),
    created_at         timestamptz not null default clock_timestamp()
);
create index on coterie.refunds (payment_id);
create index on coterie.refunds (bill_id);
create index on coterie.refunds (branch_id, created_at);
-- The database itself refuses to give back more than was paid
create function coterie.check_refund() returns trigger language plpgsql set search_path = '' as $$
declare paid numeric; given numeric;
begin
    select amount + tip into paid from coterie.dine_payments where id = new.payment_id and status = 'paid' for update;
    if paid is null then raise exception 'Only a received payment can be refunded'; end if;
    select coalesce(sum(amount), 0) into given from coterie.refunds
     where payment_id = new.payment_id and status <> 'failed' and id <> new.id;
    if new.status <> 'failed' and given + new.amount > paid then raise exception 'Refund is more than the payment'; end if;
    return new;
end $$;
create trigger check_refund before insert or update on coterie.refunds for each row execute function coterie.check_refund();

create table coterie.cash_movements (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    session_id text not null references coterie.register_sessions (id),
    type       text not null check (type in ('deposit', 'withdrawal', 'expense')),
    amount     numeric(12,2) not null check (amount > 0),
    reason     text not null check (reason <> ''),
    expense_id text,
    created_by text default coterie.this_staff(),
    created_at timestamptz not null default clock_timestamp()
);
create index on coterie.cash_movements (session_id);

alter table coterie.bookings
    add column branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    add column customer_id   text references coterie.customers (id) on delete set null,
    add column starts_at     timestamptz,
    add column ends_at       timestamptz,  -- includes the time to clear the table
    add column source        text not null default 'website' check (source in ('website', 'phone', 'walk_in')),
    add column advance_paid  numeric(10,2) not null default 0 check (advance_paid >= 0),
    add column advance_method text not null default '',
    add column seated_at     timestamptz,
    add column bill_id       text references coterie.dine_bills (id),
    add column reminded_at   timestamptz,
    drop constraint bookings_status_check,
    add constraint bookings_status_check check (status in ('Pending', 'Confirmed', 'Seated', 'Completed', 'Cancelled', 'No Show'));
create index on coterie.bookings (branch_id, starts_at);

alter table coterie.waiter_calls
    add column branch_id text not null default coterie.this_branch() references coterie.branches (id),
    add column reason    text not null default 'help' check (reason in ('help', 'bill'));
alter table coterie.messages add column branch_id text not null default coterie.this_branch() references coterie.branches (id);

-- ---------------------------------------------------------------- existing data

update coterie.bookings set
    starts_at = ((date at time zone 'UTC')::date + to_timestamp(time, 'HH12:MI AM')::time) at time zone 'Asia/Kolkata'
 where time ~* '^\d{1,2}:\d{2} (AM|PM)$';
update coterie.bookings set ends_at = starts_at + interval '105 minutes' where starts_at is not null;

update coterie.dine_bills b set
    subtotal = t.sum, total = t.sum, taxable = t.sum,
    stage = case when b.status = 'void' then 'Cancelled' when b.status = 'paid' then 'Completed' else 'Confirmed' end,
    completed_at = b.paid_at
  from (select b2.id, coalesce(sum(o.total) filter (where o.status <> 'Cancelled'), 0) as sum
          from coterie.dine_bills b2 left join coterie.dine_orders o on o.bill_id = b2.id group by b2.id) t
 where t.id = b.id;
insert into coterie.order_items (bill_id, ticket_id, food_id, name, category, quantity, unit_price, prep_mins, status, ready_at, served_at, created_at)
select o.bill_id, o.id, i ->> 'foodId', i ->> 'name', coalesce(f.category, ''), (i ->> 'quantity')::int, (i ->> 'price')::numeric,
       greatest(o.ready_in_minutes, 1), o.status, null, null, o.created_at
  from coterie.dine_orders o cross join lateral jsonb_array_elements(o.items) i left join coterie.foods f on f.id = i ->> 'foodId';

-- Website delivery orders join the same order system, keeping their own row for the customer's account
insert into coterie.dine_bills (table_number, status, phone, channel, order_type, stage, customer_id, customer_name, note, subtotal, discount,
        discount_flat, taxable, total, coupon_code, points_redeemed, web_order_id, delivery_address, paid_at, delivered_at, completed_at, created_at)
select '', case when o.payment then 'paid' else 'open' end, coalesce(regexp_replace(o.address ->> 'phone', '\D', '', 'g'), ''), 'website', 'delivery',
       case o.status when 'Delivered' then 'Completed' when 'Out for delivery' then 'Served' else 'Confirmed' end,
       c.id, trim(coalesce(o.address ->> 'firstName', '') || ' ' || coalesce(o.address ->> 'lastName', '')), o.note, o.subtotal, o.discount,
       o.discount, o.amount, o.amount, o.coupon_code, o.points_redeemed, o.id, o.address, case when o.payment then o.date end,
       case when o.status = 'Delivered' then o.date end, case when o.status = 'Delivered' then o.date end, o.date
  from coterie.orders o left join coterie.customers c on c.id = o.user_id
 where o.status in ('Food Processing', 'Out for delivery', 'Delivered');
insert into coterie.dine_orders (bill_id, table_number, items, note, total, status, ready_in_minutes, request_id, source, created_at)
select b.id, '', (select jsonb_agg(jsonb_build_object('foodId', i ->> '_id', 'name', i ->> 'name', 'price', (i ->> 'price')::numeric, 'quantity', (i ->> 'quantity')::int))
                    from jsonb_array_elements(o.items) i),
       o.note, o.subtotal, case when o.status = 'Food Processing' then 'New' else 'Served' end, 15, 'web-' || o.id, 'website', o.date
  from coterie.dine_bills b join coterie.orders o on o.id = b.web_order_id;
insert into coterie.order_items (bill_id, ticket_id, food_id, name, category, quantity, unit_price, status, created_at)
select k.bill_id, k.id, i ->> 'foodId', i ->> 'name', coalesce(f.category, ''), (i ->> 'quantity')::int, (i ->> 'price')::numeric, k.status, k.created_at
  from coterie.dine_orders k cross join lateral jsonb_array_elements(k.items) i left join coterie.foods f on f.id = i ->> 'foodId'
 where k.source = 'website';
insert into coterie.dine_payments (bill_id, amount, method, status, razorpay_order_id, payment_id, paid_at, created_at)
select b.id, o.amount, case when o.payment_method = 'COD' then 'cash' else 'online' end, 'paid', nullif(o.razorpay_order_id, ''), o.payment_id, o.date, o.date
  from coterie.dine_bills b join coterie.orders o on o.id = b.web_order_id where o.payment and o.amount > 0;

update coterie.dine_bills b set order_number = 'TCH-' || n.nr
  from (select id, row_number() over (order by created_at, id) as nr from coterie.dine_bills) n where n.id = b.id;
update coterie.dine_orders k set kot_number = 'K' || n.nr
  from (select id, row_number() over (order by created_at, id) as nr from coterie.dine_orders) n where n.id = k.id;
insert into coterie.counters (branch_id, name, value)
select 'main', 'order', count(*) from coterie.dine_bills union all select 'main', 'kot', count(*) from coterie.dine_orders;

-- Every order gets its number in the database, whichever screen it comes from
create function coterie.number_order() returns trigger language plpgsql set search_path = '' as $$
begin
    if new.order_number is null then
        new.order_number := (select code from coterie.branches where id = new.branch_id) || '-' || coterie.next_number(new.branch_id, 'order');
    end if;
    return new;
end $$;
create trigger number_order before insert on coterie.dine_bills for each row execute function coterie.number_order();
create function coterie.number_ticket() returns trigger language plpgsql set search_path = '' as $$
begin
    if new.kot_number = '' then new.kot_number := 'K' || coterie.next_number(new.branch_id, 'kot'); end if;
    return new;
end $$;
create trigger number_ticket before insert on coterie.dine_orders for each row execute function coterie.number_ticket();
create trigger touch before update on coterie.dine_bills for each row execute function coterie.touch();

-- Two bookings of one table may never overlap
create function coterie.check_booking() returns trigger language plpgsql set search_path = '' as $$
begin
    if new.table_id is null or new.starts_at is null or new.status not in ('Pending', 'Confirmed', 'Seated') then return new; end if;
    perform 1 from coterie.dining_tables where id = new.table_id for update;
    if exists (select 1 from coterie.bookings b where b.table_id = new.table_id and b.id <> new.id
                and b.status in ('Pending', 'Confirmed', 'Seated') and b.starts_at < new.ends_at and b.ends_at > new.starts_at) then
        raise exception 'This table is already booked for the selected date and time' using errcode = '23P01';
    end if;
    return new;
end $$;
create trigger check_booking before insert or update of table_id, starts_at, ends_at, status on coterie.bookings
    for each row execute function coterie.check_booking();
