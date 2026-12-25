-- Branches, staff logins, roles, settings, audit log, numbering.
-- Only adds to the "coterie" schema. Existing rows go to the branch "main".

-- Who is asking. The server sets these inside each staff request; they are empty for guests and timed jobs.
create function coterie.this_branch() returns text language sql stable set search_path = ''
as $$ select coalesce(nullif(current_setting('coterie.branch', true), ''), 'main') $$;
create function coterie.this_staff() returns text language sql stable set search_path = ''
as $$ select nullif(current_setting('coterie.staff', true), '') $$;
create function coterie.may(needed text) returns boolean language sql stable set search_path = ''
as $$ select coalesce(current_setting('coterie.perms', true), '') in ('', '*')
          or position(',' || needed || ',' in current_setting('coterie.perms', true)) > 0 $$;
create function coterie.in_branch(row_branch text) returns boolean language sql stable set search_path = ''
as $$ select coalesce(current_setting('coterie.branch', true), '') = '' or row_branch = current_setting('coterie.branch', true) $$;
create function coterie.touch() returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
create function coterie.no_change() returns trigger language plpgsql set search_path = ''
as $$ begin raise exception 'Rows of % are never changed or deleted', tg_table_name; end $$;

create table coterie.restaurants (
    id         text primary key default coterie.new_id(),
    name       text not null,
    created_at timestamptz not null default clock_timestamp()
);
insert into coterie.restaurants (id, name) values ('main', 'The Coterie House');

create table coterie.branches (
    id            text primary key default coterie.new_id(),
    restaurant_id text not null default 'main' references coterie.restaurants (id),
    name          text not null,
    code          text not null unique check (code ~ '^[A-Z0-9]{1,6}$'),  -- starts every order number
    address       text not null default '',
    phone         text not null default '',
    is_active     boolean not null default true,
    created_at    timestamptz not null default clock_timestamp()
);
insert into coterie.branches (id, name, code) values ('main', 'The Coterie House', 'TCH');

create table coterie.roles (
    id        text primary key default coterie.new_id(),
    name      text not null unique,
    is_system boolean not null default false
);
create table coterie.role_permissions (
    role_id    text not null references coterie.roles (id) on delete cascade,
    permission text not null,  -- the list is in src/server/erp/permissions.ts
    primary key (role_id, permission)
);

create table coterie.employees (
    id                text primary key default coterie.new_id(),
    branch_id         text not null default coterie.this_branch() references coterie.branches (id),
    employee_code     text not null,
    name              text not null,
    phone             text not null default '',
    email             text not null default '',
    address           text not null default '',
    department        text not null default 'Service'
        check (department in ('Kitchen', 'Service', 'Cashier', 'Management', 'Delivery', 'Cleaning', 'Administration')),
    designation       text not null default '',
    joining_date      date,
    salary            numeric(12,2) check (salary >= 0),
    status            text not null default 'active' check (status in ('active', 'on_leave', 'left')),
    emergency_contact text not null default '',
    weekly_off        integer check (weekly_off between 0 and 6),  -- 0 = Sunday
    -- Login. Empty for employees who do not use the staff screens
    username          text unique check (username ~ '^[a-z0-9._-]{3,40}$'),
    password          text,  -- bcrypt hash, never the password itself
    role_id           text references coterie.roles (id),
    all_branches      boolean not null default false,
    session_version   integer not null default 1,  -- raising it signs the person out everywhere
    last_login_at     timestamptz,
    created_at        timestamptz not null default clock_timestamp(),
    updated_at        timestamptz not null default clock_timestamp(),
    created_by        text default coterie.this_staff(),
    unique (branch_id, employee_code)
);
create trigger touch before update on coterie.employees for each row execute function coterie.touch();

create table coterie.settings (
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    key        text not null,
    value      jsonb not null,
    updated_at timestamptz not null default clock_timestamp(),
    updated_by text default coterie.this_staff(),
    primary key (branch_id, key)
);

create table coterie.audit_logs (
    id         bigint generated always as identity primary key,
    branch_id  text not null default coterie.this_branch(),
    staff_id   text default coterie.this_staff(),
    staff_name text not null default '',
    action     text not null,
    entity     text not null default '',
    entity_id  text not null default '',
    details    jsonb not null default '{}',
    created_at timestamptz not null default clock_timestamp()
);
create index on coterie.audit_logs (branch_id, created_at desc);
create index on coterie.audit_logs (entity, entity_id);
create trigger no_change before update or delete on coterie.audit_logs for each row execute function coterie.no_change();

-- A repeated tap or retry gets the first answer instead of doing the work twice
create table coterie.idempotency_keys (
    key        text primary key,
    branch_id  text not null default coterie.this_branch(),
    response   jsonb,
    created_at timestamptz not null default clock_timestamp()
);

create table coterie.counters (
    branch_id text not null default coterie.this_branch(),
    name      text not null,
    value     bigint not null default 0,
    primary key (branch_id, name)
);
-- The row stays locked until the order is saved, so numbers have no gaps and no doubles
create function coterie.next_number(in_branch text, counter text) returns bigint language sql volatile set search_path = ''
as $$ insert into coterie.counters as c (branch_id, name, value) values (in_branch, counter, 1)
      on conflict (branch_id, name) do update set value = c.value + 1 returning value $$;

-- The 11 roles. The owner can change what they may do under Settings.
insert into coterie.roles (id, name, is_system) values
    ('super_admin', 'Super Admin', true),
    ('owner', 'Restaurant Owner', true),
    ('manager', 'Restaurant Manager', true),
    ('branch_manager', 'Branch Manager', true),
    ('cashier', 'Cashier', true),
    ('head_chef', 'Head Chef', true),
    ('kitchen_staff', 'Kitchen Staff', true),
    ('waiter', 'Waiter', true),
    ('inventory_manager', 'Inventory Manager', true),
    ('accountant', 'Accountant', true),
    ('delivery', 'Delivery Staff', true);
insert into coterie.role_permissions (role_id, permission)
select role_id, unnest(string_to_array(list, ' ')) from (values
    ('super_admin', 'dashboard.view orders.view orders.create orders.edit orders.cancel payments.take payments.refund discounts.give discounts.approve register.use register.manage kitchen.view kitchen.update tables.view tables.service tables.manage reservations.view reservations.manage menu.view menu.manage inventory.view inventory.manage recipes.view recipes.manage purchase.view purchase.request purchase.order purchase.approve purchase.receive suppliers.manage suppliers.pay customers.view customers.manage offers.manage staff.view staff.manage attendance.manage expenses.view expenses.manage expenses.approve reports.view messages.view messages.send delivery.manage delivery.own events.manage branches.manage settings.manage roles.manage audit.view'),
    ('owner', 'dashboard.view orders.view orders.create orders.edit orders.cancel payments.take payments.refund discounts.give discounts.approve register.use register.manage kitchen.view kitchen.update tables.view tables.service tables.manage reservations.view reservations.manage menu.view menu.manage inventory.view inventory.manage recipes.view recipes.manage purchase.view purchase.request purchase.order purchase.approve purchase.receive suppliers.manage suppliers.pay customers.view customers.manage offers.manage staff.view staff.manage attendance.manage expenses.view expenses.manage expenses.approve reports.view messages.view messages.send delivery.manage delivery.own events.manage branches.manage settings.manage roles.manage audit.view'),
    ('manager', 'dashboard.view orders.view orders.create orders.edit orders.cancel payments.take payments.refund discounts.give discounts.approve register.use register.manage kitchen.view kitchen.update tables.view tables.service tables.manage reservations.view reservations.manage menu.view menu.manage inventory.view inventory.manage recipes.view recipes.manage purchase.view purchase.request purchase.order purchase.approve purchase.receive suppliers.manage suppliers.pay customers.view customers.manage offers.manage staff.view staff.manage attendance.manage expenses.view expenses.manage expenses.approve reports.view messages.view messages.send delivery.manage delivery.own events.manage audit.view'),
    ('branch_manager', 'dashboard.view orders.view orders.create orders.edit orders.cancel payments.take payments.refund discounts.give discounts.approve register.use register.manage kitchen.view kitchen.update tables.view tables.service tables.manage reservations.view reservations.manage menu.view menu.manage inventory.view inventory.manage recipes.view recipes.manage purchase.view purchase.request purchase.order purchase.approve purchase.receive suppliers.manage suppliers.pay customers.view customers.manage offers.manage staff.view staff.manage attendance.manage expenses.view expenses.manage expenses.approve reports.view messages.view messages.send delivery.manage delivery.own events.manage'),
    ('cashier', 'orders.view orders.create tables.view tables.service menu.view reservations.view orders.edit payments.take discounts.give register.use customers.view reservations.manage'),
    ('head_chef', 'kitchen.view kitchen.update menu.view inventory.view recipes.view recipes.manage purchase.view purchase.request'),
    ('kitchen_staff', 'kitchen.view kitchen.update'),
    ('waiter', 'orders.view orders.create tables.view tables.service menu.view reservations.view kitchen.view'),
    ('inventory_manager', 'menu.view inventory.view inventory.manage recipes.view purchase.view purchase.request purchase.order purchase.receive suppliers.manage'),
    ('accountant', 'dashboard.view orders.view purchase.view suppliers.pay expenses.view expenses.manage reports.view register.use register.manage inventory.view'),
    ('delivery', 'delivery.own')
) as x (role_id, list);
