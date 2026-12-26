-- Phones that receive notifications: push_devices for staff, customer_devices for customers.
-- Only adds two tables to "coterie"; nothing existing is changed.
create table coterie.push_devices (
    token         text primary key,
    branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    employee_id   text references coterie.employees (id) on delete cascade, -- empty: signed in with the shared password
    created_at    timestamptz not null default now(),
    last_seen_at  timestamptz not null default now()
);
create index push_devices_branch on coterie.push_devices (branch_id);
create index push_devices_employee on coterie.push_devices (employee_id);

alter table coterie.push_devices enable row level security;
create policy website on coterie.push_devices to coterie_app using (true) with check (true);
create policy branch on coterie.push_devices as restrictive to coterie_app using (coterie.in_branch(branch_id)) with check (coterie.in_branch(branch_id));
grant select, insert, update, delete on coterie.push_devices to coterie_app;

-- Kept apart from the staff phones on purpose: a customer's phone must never get news meant for staff.
create table coterie.customer_devices (
    token         text primary key,
    customer_id   text not null references coterie.customers (id) on delete cascade,
    created_at    timestamptz not null default now(),
    last_seen_at  timestamptz not null default now()
);
create index customer_devices_customer on coterie.customer_devices (customer_id);
alter table coterie.customer_devices enable row level security;
create policy website on coterie.customer_devices to coterie_app using (true) with check (true);
grant select, insert, update, delete on coterie.customer_devices to coterie_app;
