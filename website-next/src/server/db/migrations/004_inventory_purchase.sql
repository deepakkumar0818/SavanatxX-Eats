-- Ingredients, stock ledger, recipes, suppliers and purchasing.

create table coterie.suppliers (
    id              text primary key default coterie.new_id(),
    branch_id       text not null default coterie.this_branch() references coterie.branches (id),
    name            text not null,
    company         text not null default '',
    contact_person  text not null default '',
    phone           text not null default '',
    email           text not null default '',
    address         text not null default '',
    gstin           text not null default '' check (gstin = '' or gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
    category        text not null default '',
    payment_days    integer not null default 0 check (payment_days between 0 and 365),
    opening_balance numeric(12,2) not null default 0,
    is_active       boolean not null default true,
    created_at      timestamptz not null default clock_timestamp(),
    created_by      text default coterie.this_staff(),
    unique (branch_id, name)
);
create table coterie.storage_locations (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    name       text not null,
    is_active  boolean not null default true,
    created_at timestamptz not null default clock_timestamp(),
    unique (branch_id, name)
);
insert into coterie.storage_locations (id, branch_id, name) values ('main', 'main', 'Main store');

create table coterie.inventory_items (
    id              text primary key default coterie.new_id(),
    branch_id       text not null default coterie.this_branch() references coterie.branches (id),
    name            text not null,
    sku             text not null,
    category        text not null check (category in ('Vegetables', 'Fruits', 'Dairy', 'Meat', 'Seafood', 'Grains', 'Spices',
                        'Beverages', 'Packaging', 'Cleaning Supplies', 'Other')),
    description     text not null default '',
    unit            text not null check (unit in ('g', 'ml', 'piece')),  -- stock and recipes count in this unit
    purchase_unit   text not null default 'kg',
    units_per_purchase numeric(12,3) not null default 1 check (units_per_purchase > 0),  -- 1 kg = 1000 g
    min_stock       numeric(14,3) not null default 0 check (min_stock >= 0),
    max_stock       numeric(14,3) check (max_stock >= 0),
    reorder_level   numeric(14,3) not null default 0 check (reorder_level >= 0),
    current_stock   numeric(14,3) not null default 0,  -- changed only together with stock_movements
    unit_cost       numeric(14,5) not null default 0 check (unit_cost >= 0),  -- average cost of one unit
    supplier_id     text references coterie.suppliers (id) on delete set null,
    location_id     text references coterie.storage_locations (id) on delete set null,
    is_active       boolean not null default true,
    created_at      timestamptz not null default clock_timestamp(),
    created_by      text default coterie.this_staff(),
    unique (branch_id, sku),
    unique (branch_id, name)
);
create table coterie.stock_batches (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    item_id     text not null references coterie.inventory_items (id),
    location_id text references coterie.storage_locations (id),
    batch_no    text not null default '',
    expiry_date date,
    quantity    numeric(14,3) not null,
    unit_cost   numeric(14,5) not null default 0,
    received_at timestamptz not null default clock_timestamp()
);
create index on coterie.stock_batches (item_id, expiry_date) where quantity <> 0;

create table coterie.stock_movements (
    id            bigint generated always as identity primary key,
    branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    item_id       text not null references coterie.inventory_items (id),
    type          text not null check (type in ('opening', 'purchase', 'stock_in', 'stock_out', 'adjustment', 'transfer', 'return',
                      'damaged', 'wastage', 'expired', 'count', 'sale', 'sale_reversal')),
    quantity      numeric(14,3) not null,  -- plus adds, minus takes away
    balance_after numeric(14,3) not null,
    unit_cost     numeric(14,5) not null default 0,
    batch_id      text references coterie.stock_batches (id),
    location_id   text references coterie.storage_locations (id),
    reason        text not null check (reason <> ''),
    ref_type      text not null default '',
    ref_id        text not null default '',
    staff_id      text default coterie.this_staff(),
    staff_name    text not null default '',
    created_at    timestamptz not null default clock_timestamp()
);
create index on coterie.stock_movements (item_id, id desc);
create index on coterie.stock_movements (branch_id, created_at);
-- One sold dish uses each ingredient once, and gives it back at most once
create unique index stock_once on coterie.stock_movements (ref_id, item_id, type) where type in ('sale', 'sale_reversal');
create trigger no_change before update or delete on coterie.stock_movements for each row execute function coterie.no_change();

create table coterie.recipes (
    id           text primary key default coterie.new_id(),
    branch_id    text not null default coterie.this_branch() references coterie.branches (id),
    food_id      text not null references coterie.foods (id) on delete cascade,
    version      integer not null,
    portions     integer not null default 1 check (portions between 1 and 1000),
    instructions text not null default '',
    prep_mins    integer check (prep_mins between 1 and 600),
    is_active    boolean not null default true,
    created_at   timestamptz not null default clock_timestamp(),
    created_by   text default coterie.this_staff(),
    unique (branch_id, food_id, version)
);
create unique index one_active_recipe on coterie.recipes (branch_id, food_id) where is_active;
create table coterie.recipe_ingredients (
    recipe_id text not null references coterie.recipes (id) on delete cascade,
    item_id   text not null references coterie.inventory_items (id),
    quantity  numeric(14,3) not null check (quantity > 0),
    primary key (recipe_id, item_id)
);

create table coterie.purchase_requests (
    id            text primary key default coterie.new_id(),
    branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    number        text not null,
    needed_by     date,
    reason        text not null default '',
    status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'ordered')),
    requested_by  text,
    requested_name text not null default '',
    decided_by    text,
    decided_at    timestamptz,
    decision_note text not null default '',
    created_at    timestamptz not null default clock_timestamp(),
    unique (branch_id, number),
    check (decided_by is null or requested_by is null or decided_by <> requested_by)  -- nobody approves their own request
);
create table coterie.purchase_request_items (
    request_id text not null references coterie.purchase_requests (id) on delete cascade,
    item_id    text not null references coterie.inventory_items (id),
    quantity   numeric(14,3) not null check (quantity > 0),  -- in purchase units
    primary key (request_id, item_id)
);
create table coterie.purchase_orders (
    id            text primary key default coterie.new_id(),
    branch_id     text not null default coterie.this_branch() references coterie.branches (id),
    number        text not null,
    supplier_id   text not null references coterie.suppliers (id),
    request_id    text references coterie.purchase_requests (id),
    expected_on   date,
    payment_terms text not null default '',
    note          text not null default '',
    status        text not null default 'draft' check (status in ('draft', 'approved', 'partly_received', 'received', 'cancelled')),
    subtotal      numeric(12,2) not null default 0,
    discount      numeric(12,2) not null default 0 check (discount >= 0),
    tax           numeric(12,2) not null default 0,
    total         numeric(12,2) not null default 0,
    approved_by   text,
    approved_at   timestamptz,
    created_by    text default coterie.this_staff(),
    created_at    timestamptz not null default clock_timestamp(),
    unique (branch_id, number)
);
create table coterie.purchase_order_items (
    id        text primary key default coterie.new_id(),
    order_id  text not null references coterie.purchase_orders (id) on delete cascade,
    item_id   text not null references coterie.inventory_items (id),
    quantity  numeric(14,3) not null check (quantity > 0),  -- in purchase units
    rate      numeric(12,2) not null check (rate >= 0),
    tax_rate  numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
    accepted  numeric(14,3) not null default 0 check (accepted >= 0 and accepted <= quantity),
    unique (order_id, item_id)
);
create table coterie.goods_receipts (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    number      text not null,
    order_id    text not null references coterie.purchase_orders (id),
    supplier_id text not null references coterie.suppliers (id),
    note        text not null default '',
    created_by  text default coterie.this_staff(),
    created_at  timestamptz not null default clock_timestamp(),
    unique (branch_id, number)
);
create table coterie.goods_receipt_items (
    id            text primary key default coterie.new_id(),
    receipt_id    text not null references coterie.goods_receipts (id) on delete cascade,
    order_item_id text not null references coterie.purchase_order_items (id),
    item_id       text not null references coterie.inventory_items (id),
    received      numeric(14,3) not null check (received >= 0),
    accepted      numeric(14,3) not null check (accepted >= 0),
    rejected      numeric(14,3) not null default 0 check (rejected >= 0),
    damaged       numeric(14,3) not null default 0 check (damaged >= 0),
    batch_no      text not null default '',
    expiry_date   date,
    check (received = accepted + rejected + damaged)
);
create table coterie.supplier_invoices (
    id             text primary key default coterie.new_id(),
    branch_id      text not null default coterie.this_branch() references coterie.branches (id),
    supplier_id    text not null references coterie.suppliers (id),
    order_id       text references coterie.purchase_orders (id),
    invoice_number text not null,
    invoice_date   date not null,
    due_date       date,
    amount         numeric(12,2) not null check (amount > 0),
    tax            numeric(12,2) not null default 0 check (tax >= 0),
    created_by     text default coterie.this_staff(),
    created_at     timestamptz not null default clock_timestamp(),
    unique (supplier_id, invoice_number)
);
create table coterie.supplier_payments (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    supplier_id text not null references coterie.suppliers (id),
    invoice_id  text references coterie.supplier_invoices (id),
    amount      numeric(12,2) not null check (amount > 0),
    method      text not null check (method in ('cash', 'upi', 'card', 'bank')),
    reference   text not null default '',
    paid_on     date not null,
    created_by  text default coterie.this_staff(),
    created_at  timestamptz not null default clock_timestamp()
);
create index on coterie.supplier_payments (supplier_id);
