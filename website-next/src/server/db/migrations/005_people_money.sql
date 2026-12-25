-- Loyalty ledger, feedback, shifts, attendance, leave, expenses.

create table coterie.loyalty_transactions (
    id          bigint generated always as identity primary key,
    branch_id   text not null default coterie.this_branch(),
    customer_id text not null references coterie.customers (id) on delete cascade,
    type        text not null check (type in ('earn', 'redeem', 'redeem_reversal', 'earn_reversal', 'referral', 'adjustment')),
    points      integer not null,
    source      text not null,     -- 'web:<order id>', 'bill:<bill id>' ...
    note        text not null default '',
    created_by  text default coterie.this_staff(),
    created_at  timestamptz not null default clock_timestamp(),
    unique (type, source)          -- the same reward is never credited twice
);
create index on coterie.loyalty_transactions (customer_id, id);
create trigger no_change before update on coterie.loyalty_transactions for each row execute function coterie.no_change();

create function coterie.points_per_100() returns numeric language sql stable set search_path = ''
as $$ select coalesce((select (value ->> 'pointsPer100')::numeric from coterie.settings where branch_id = 'main' and key = 'loyalty'), 10) $$;
-- Points of website orders follow the order itself, so they can never disagree
create function coterie.web_order_points() returns trigger language plpgsql set search_path = '' as $$
begin
    if not exists (select 1 from coterie.customers where id = new.user_id) then return new; end if;
    if new.points_redeemed > 0 and new.status <> 'Payment Failed' then
        insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source)
        values (new.branch_id, new.user_id, 'redeem', -new.points_redeemed, 'web:' || new.id) on conflict do nothing;
    elsif new.points_redeemed > 0 and tg_op = 'UPDATE' then
        insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source)
        values (new.branch_id, new.user_id, 'redeem_reversal', new.points_redeemed, 'web:' || new.id) on conflict do nothing;
    end if;
    if new.status = 'Delivered' and floor(new.amount / 100 * coterie.points_per_100()) > 0 then
        insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source)
        values (new.branch_id, new.user_id, 'earn', floor(new.amount / 100 * coterie.points_per_100()), 'web:' || new.id) on conflict do nothing;
    end if;
    return new;
end $$;
create trigger web_order_points after insert or update of status on coterie.orders for each row execute function coterie.web_order_points();
insert into coterie.loyalty_transactions (branch_id, customer_id, type, points, source, created_at)
select 'main', o.user_id, 'redeem', -o.points_redeemed, 'web:' || o.id, o.date from coterie.orders o join coterie.customers c on c.id = o.user_id
 where o.points_redeemed > 0 and o.status <> 'Payment Failed'
union all
select 'main', o.user_id, 'earn', floor(o.amount / 10), 'web:' || o.id, o.date from coterie.orders o join coterie.customers c on c.id = o.user_id
 where o.status = 'Delivered' and o.amount >= 10;

create table coterie.feedback (
    id             text primary key default coterie.new_id(),
    branch_id      text not null default coterie.this_branch() references coterie.branches (id),
    bill_id        text unique references coterie.dine_bills (id),
    customer_id    text references coterie.customers (id) on delete set null,
    customer_name  text not null default '',
    phone          text not null default '',
    rating         integer not null check (rating between 1 and 5),
    food_rating    integer check (food_rating between 1 and 5),
    service_rating integer check (service_rating between 1 and 5),
    comment        text not null default '',
    status         text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
    resolution     text not null default '',
    handled_by     text references coterie.employees (id) on delete set null,
    resolved_at    timestamptz,
    created_at     timestamptz not null default clock_timestamp()
);
create index on coterie.feedback (branch_id, created_at desc);
insert into coterie.feedback (branch_id, bill_id, customer_id, phone, rating, comment, status, created_at)
select branch_id, id, customer_id, phone, rating, comment, case when rating <= 3 then 'new' else 'resolved' end, rated_at
  from coterie.dine_bills where rating is not null;

create table coterie.shifts (
    id         text primary key default coterie.new_id(),
    branch_id  text not null default coterie.this_branch() references coterie.branches (id),
    name       text not null,
    start_time time not null,
    end_time   time not null,
    is_active  boolean not null default true,
    unique (branch_id, name)
);
create table coterie.roster (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    employee_id text not null references coterie.employees (id),
    shift_id    text not null references coterie.shifts (id),
    day         date not null,
    unique (employee_id, day)
);
create table coterie.attendance (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    employee_id text not null references coterie.employees (id),
    day         date not null,
    status      text not null default 'present' check (status in ('present', 'absent', 'half_day', 'leave', 'weekly_off')),
    check_in    timestamptz,
    check_out   timestamptz,
    note        text not null default '',
    unique (employee_id, day),
    check (check_out is null or check_out >= check_in)
);
create table coterie.leave_requests (
    id          text primary key default coterie.new_id(),
    branch_id   text not null default coterie.this_branch() references coterie.branches (id),
    employee_id text not null references coterie.employees (id),
    from_day    date not null,
    to_day      date not null,
    kind        text not null default 'casual' check (kind in ('casual', 'sick', 'earned', 'unpaid')),
    reason      text not null default '',
    status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    decided_by  text,
    created_at  timestamptz not null default clock_timestamp(),
    check (to_day >= from_day),
    check (decided_by is null or decided_by <> employee_id)
);

create table coterie.expenses (
    id             text primary key default coterie.new_id(),
    branch_id      text not null default coterie.this_branch() references coterie.branches (id),
    category       text not null check (category in ('Rent', 'Electricity', 'Water', 'Internet', 'Salaries', 'Maintenance',
                       'Transportation', 'Marketing', 'Cleaning', 'Other')),
    spent_on       date not null,
    amount         numeric(12,2) not null check (amount > 0),
    method         text not null check (method in ('cash', 'upi', 'card', 'bank')),
    vendor         text not null default '',
    note           text not null default '',
    attachment     text not null default '',
    status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    repeats        text not null default 'no' check (repeats in ('no', 'weekly', 'monthly')),
    repeated_from  text references coterie.expenses (id),
    session_id     text references coterie.register_sessions (id),
    decided_by     text,
    decided_at     timestamptz,
    created_by     text default coterie.this_staff(),
    created_at     timestamptz not null default clock_timestamp()
);
create index on coterie.expenses (branch_id, spent_on);
create unique index expense_repeat_once on coterie.expenses (repeated_from, spent_on) where repeated_from is not null;
alter table coterie.cash_movements add constraint cash_movements_expense foreign key (expense_id) references coterie.expenses (id);
