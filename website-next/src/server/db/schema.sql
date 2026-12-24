-- The Coterie House: everything lives in its own schema called "coterie".
-- This file only creates new things. It never changes or deletes anything that already exists,
-- and it stops without doing anything if "coterie" is already there.

create schema coterie;
revoke all on schema coterie from public;

-- 24 letters and digits, the same shape as the ids the apps already use
create function coterie.new_id() returns text
language sql volatile set search_path = ''
as $$ select left(replace(gen_random_uuid()::text, '-', ''), 24) $$;

create table coterie.foods (
    id            text primary key default coterie.new_id(),
    name          text not null,
    description   text not null,
    price         numeric(10,2) not null check (price >= 0),
    image         text not null,
    category      text not null,
    status        text not null default 'available' check (status in ('available', 'unavailable', 'out_of_stock')),
    rating        numeric(3,2) not null default 4.2 check (rating between 0 and 5),
    reviews       integer not null default 0 check (reviews >= 0),
    delivery_time text not null default '25-30 min',
    is_veg        boolean not null default true,
    is_bestseller boolean not null default false,
    marked_new    boolean not null default false,
    offer         text not null default '',
    spice         text not null default '' check (spice in ('', 'none', 'mild', 'medium', 'hot')),
    allergens     text[] not null default '{}',
    prep_mins     integer not null default 15 check (prep_mins between 1 and 180),
    stock         integer check (stock >= 0),  -- empty = not counted
    created_at    timestamptz not null default clock_timestamp()
);

create table coterie.dining_tables (
    id                text primary key default coterie.new_id(),
    table_number      text not null unique,
    table_name        text not null default '',
    capacity          integer not null check (capacity between 1 and 20),
    location          text not null default 'indoor' check (location in ('indoor', 'outdoor', 'balcony', 'private', 'rooftop')),
    status            text not null default 'available' check (status in ('available', 'occupied', 'reserved', 'maintenance')),
    features          text[] not null default '{}',
    min_booking_hours numeric(5,2) not null default 1,
    price_per_hour    numeric(10,2) not null default 0,
    image             text not null default '',
    description       text not null default '',
    qr_token          text unique,  -- secret part of the table's QR link
    is_active         boolean not null default true,
    created_at        timestamptz not null default clock_timestamp()
);

create table coterie.customers (
    id         text primary key default coterie.new_id(),
    name       text not null,
    email      text not null unique,
    password   text not null,  -- bcrypt hash, never the password itself
    cart_data  jsonb not null default '{}',
    birthday   text check (birthday ~ '^\d{4}-\d{2}-\d{2}$'),
    created_at timestamptz not null default clock_timestamp()
);

create table coterie.orders (
    id                text primary key default coterie.new_id(),
    user_id           text not null,
    items             jsonb not null,  -- name and price as they were when ordered
    subtotal          numeric(10,2) not null default 0,
    discount          numeric(10,2) not null default 0,
    coupon_code       text not null default '',
    points_redeemed   integer not null default 0 check (points_redeemed >= 0),
    amount            numeric(10,2) not null check (amount >= 0),  -- what the customer pays
    note              text not null default '',
    address           jsonb not null,
    status            text not null default 'Food Processing',
    date              timestamptz not null default clock_timestamp(),
    payment           boolean not null default false,
    payment_method    text not null default 'Online',
    payment_id        text not null default '',
    razorpay_order_id text not null default ''
);
create index on coterie.orders (user_id, date desc);
create index on coterie.orders (date);

create table coterie.bookings (
    id                text primary key default coterie.new_id(),
    name              text not null,
    email             text not null,
    phone             text not null,
    date              timestamptz not null,
    time              text not null,
    guests            text not null,
    table_id          text references coterie.dining_tables (id) on delete set null,
    table_number      text not null default '',
    table_name        text not null default '',
    occasion          text not null default '',
    special_requests  text not null default '',
    status            text not null default 'Pending' check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
    pre_ordered_items jsonb not null default '[]',
    pre_order_total   numeric(10,2) not null default 0,
    has_pre_order     boolean not null default false,
    pre_order_payment boolean not null default false,
    payment_id        text not null default '',
    razorpay_order_id text not null default '',
    payment_status    text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
    created_at        timestamptz not null default clock_timestamp()
);
create index on coterie.bookings (table_id, date);
create index on coterie.bookings (date);
create index on coterie.bookings (email);
create index on coterie.bookings (phone);

-- One bill per table visit: opened by the first order, closed when fully paid
create table coterie.dine_bills (
    id              text primary key default coterie.new_id(),
    table_id        text references coterie.dining_tables (id) on delete set null,
    table_number    text not null,
    status          text not null default 'open' check (status in ('open', 'paid', 'void')),
    phone           text not null default '',
    receipt_token   text not null unique,
    paid_at         timestamptz,
    rating_due_at   timestamptz,
    rating_asked_at timestamptz,
    rating          integer check (rating between 1 and 5),
    comment         text not null default '',
    rated_at        timestamptz,
    created_at      timestamptz not null default clock_timestamp()
);
-- The database itself guarantees that a table never has two open bills
create unique index on coterie.dine_bills (table_id) where status = 'open';
create index on coterie.dine_bills (table_id);
create index on coterie.dine_bills (status, rating_due_at);
create index on coterie.dine_bills (phone, paid_at desc);

create table coterie.dine_payments (
    id                text primary key default coterie.new_id(),
    bill_id           text not null references coterie.dine_bills (id) on delete cascade,
    amount            numeric(10,2) not null check (amount >= 0),
    tip               numeric(10,2) not null default 0 check (tip >= 0),
    method            text not null default 'online' check (method in ('online', 'cash')),
    status            text not null default 'pending' check (status in ('pending', 'paid')),
    phone             text not null default '',
    razorpay_order_id text unique,  -- empty for cash
    payment_id        text not null default '',
    paid_at           timestamptz,
    created_at        timestamptz not null default clock_timestamp()
);
create index on coterie.dine_payments (bill_id);
create index on coterie.dine_payments (paid_at);

create table coterie.dine_orders (
    id               text primary key default coterie.new_id(),
    bill_id          text not null references coterie.dine_bills (id) on delete cascade,
    table_id         text references coterie.dining_tables (id) on delete set null,
    table_number     text not null,
    items            jsonb not null,  -- name and price as they were when ordered
    note             text not null default '',
    total            numeric(10,2) not null check (total >= 0),
    status           text not null default 'New' check (status in ('New', 'Cooking', 'Ready', 'Served', 'Cancelled')),
    ready_in_minutes integer not null,
    request_id       text not null unique,  -- a double tap never creates a second order
    created_at       timestamptz not null default clock_timestamp()
);
create index on coterie.dine_orders (bill_id);
create index on coterie.dine_orders (table_id);
create index on coterie.dine_orders (status);
create index on coterie.dine_orders (created_at);

create table coterie.waiter_calls (
    id           text primary key default coterie.new_id(),
    table_id     text references coterie.dining_tables (id) on delete cascade,
    table_number text not null,
    status       text not null default 'open' check (status in ('open', 'done')),
    created_at   timestamptz not null default clock_timestamp()
);
create unique index on coterie.waiter_calls (table_id) where status = 'open';
create index on coterie.waiter_calls (table_id);

create table coterie.messages (
    id         text primary key default coterie.new_id(),
    type       text not null check (type in ('contact', 'event')),
    name       text not null,
    phone      text not null default '',
    email      text not null default '',
    subject    text not null default '',
    message    text not null default '',
    event_date text not null default '',
    guests     integer,
    status     text not null default 'new' check (status in ('new', 'done')),
    created_at timestamptz not null default clock_timestamp()
);
create index on coterie.messages (created_at desc);

-- Remembers which once-a-day jobs already ran, so a restart never repeats them
create table coterie.job_runs (
    id     text primary key,
    ran_at timestamptz not null default now()
);
