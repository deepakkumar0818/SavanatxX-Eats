-- WhatsApp log, campaigns, party bookings.

create table coterie.campaigns (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    title      text not null,
    template   text not null,  -- approved WhatsApp template name
    audience   text not null default 'all' check (audience in ('all', 'vip', 'inactive', 'birthday')),
    status     text not null default 'draft' check (status in ('draft', 'sent')),
    recipients integer not null default 0,
    sent_at    timestamptz,
    created_by text default coterie.this_staff(),
    created_at timestamptz not null default clock_timestamp()
);
create table coterie.message_logs (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    phone       text not null,
    kind        text not null,
    payload     jsonb not null,
    campaign_id text references coterie.campaigns (id),
    status      text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'skipped')),
    error       text not null default '',
    attempts    integer not null default 0,
    retry_at    timestamptz,
    wa_id       text unique,
    created_at  timestamptz not null default clock_timestamp(),
    updated_at  timestamptz not null default clock_timestamp()
);
create index on coterie.message_logs (branch_id, created_at desc);
create index on coterie.message_logs (retry_at) where retry_at is not null;
create unique index campaign_once on coterie.message_logs (campaign_id, phone) where campaign_id is not null;

create table coterie.party_bookings (
    id               text primary key default coterie.new_id(),
    branch_id        text not null default coterie.this_branch() references coterie.branches (id),
    number           text not null,
    customer_id      text references coterie.customers (id) on delete set null,
    customer_name    text not null,
    phone            text not null default '',
    email            text not null default '',
    event_type       text not null check (event_type in ('Birthday', 'Corporate', 'Private party', 'Catering', 'Anniversary', 'Other')),
    event_date       date not null,
    start_time       time,
    guests           integer not null check (guests between 1 and 5000),
    venue            text not null default '',
    menu             text not null default '',
    per_person       numeric(10,2) not null default 0 check (per_person >= 0),
    decoration       numeric(12,2) not null default 0 check (decoration >= 0),
    other_charges    numeric(12,2) not null default 0 check (other_charges >= 0),
    discount         numeric(12,2) not null default 0 check (discount >= 0),
    tax_rate         numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
    total            numeric(12,2) not null default 0 check (total >= 0),
    status           text not null default 'Enquiry' check (status in ('Enquiry', 'Quoted', 'Confirmed', 'Completed', 'Cancelled')),
    invoice_number   text,
    note             text not null default '',
    created_by       text default coterie.this_staff(),
    created_at       timestamptz not null default clock_timestamp(),
    unique (branch_id, number)
);
create table coterie.party_payments (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    party_id   text not null references coterie.party_bookings (id),
    amount     numeric(12,2) not null check (amount > 0),
    method     text not null check (method in ('cash', 'upi', 'card', 'bank')),
    reference  text not null default '',
    session_id text references coterie.register_sessions (id),
    created_by text default coterie.this_staff(),
    created_at timestamptz not null default clock_timestamp()
);
create index on coterie.party_payments (party_id);
