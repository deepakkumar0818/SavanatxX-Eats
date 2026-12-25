-- Row level security for every table of "coterie", and only those.
-- The website's login may use the tables; on top of that, staff requests are held to their branch and permissions.

do $$
declare t record;
begin
    for t in select c.relname as name,
                    exists (select 1 from pg_policies p where p.schemaname = 'coterie' and p.tablename = c.relname and p.policyname = 'website') as ruled,
                    exists (select 1 from information_schema.columns i where i.table_schema = 'coterie' and i.table_name = c.relname and i.column_name = 'branch_id') as branched
               from pg_class c where c.relnamespace = 'coterie'::regnamespace and c.relkind = 'r'
    loop
        execute format('alter table coterie.%I enable row level security', t.name);
        if not t.ruled then
            execute format('create policy website on coterie.%I to coterie_app using (true) with check (true)', t.name);
        end if;
        if t.branched and t.name not in ('foods', 'loyalty_transactions') then
            execute format('create policy branch on coterie.%I as restrictive to coterie_app using (coterie.in_branch(branch_id)) with check (coterie.in_branch(branch_id))', t.name);
        end if;
    end loop;
end $$;
create policy branch on coterie.foods as restrictive to coterie_app using (branch_id is null or coterie.in_branch(branch_id));

-- table, what is needed to read it, what is needed to change it ('' = any signed-in staff)
do $$
declare r record; cmd text;
begin
    for r in select * from (values
        ('role_permissions',   '',                'roles.manage'),
        ('roles',              '',                'roles.manage'),
        ('branches',           '',                'branches.manage'),
        ('employees',          '',                'staff.manage'),
        ('settings',           '',                'settings.manage'),
        ('audit_logs',         'audit.view',      ''),
        ('dine_payments',      'orders.view',     'payments.take'),
        ('refunds',            'orders.view',     'payments.refund'),
        ('register_sessions',  'register.use',    'register.use'),
        ('cash_movements',     'register.use',    'register.use'),
        ('coupons',            '',                'offers.manage'),
        ('inventory_items',    'inventory.view',  'inventory.manage'),
        ('stock_batches',      'inventory.view',  'inventory.manage'),
        ('stock_movements',    'inventory.view',  'inventory.manage'),
        ('recipes',            'recipes.view',    'recipes.manage'),
        ('recipe_ingredients', 'recipes.view',    'recipes.manage'),
        ('suppliers',          'purchase.view',   'suppliers.manage'),
        ('purchase_orders',    'purchase.view',   'purchase.order'),
        ('supplier_invoices',  'purchase.view',   'suppliers.pay'),
        ('supplier_payments',  'purchase.view',   'suppliers.pay'),
        ('expenses',           'expenses.view',   'expenses.manage'),
        ('campaigns',          'messages.view',   'messages.send'),
        ('party_bookings',     'events.manage',   'events.manage'),
        ('party_payments',     'events.manage',   'events.manage')
    ) as x (name, reading, writing)
    loop
        if r.reading <> '' then
            execute format('create policy may_read on coterie.%I as restrictive for select to coterie_app using (coterie.may(%L))', r.name, r.reading);
        end if;
        if r.writing <> '' then
            execute format('create policy may_add on coterie.%I as restrictive for insert to coterie_app with check (coterie.may(%L))', r.name, r.writing);
            execute format('create policy may_change on coterie.%I as restrictive for update to coterie_app using (coterie.may(%L))', r.name, r.writing);
            execute format('create policy may_delete on coterie.%I as restrictive for delete to coterie_app using (coterie.may(%L))', r.name, r.writing);
        end if;
    end loop;
end $$;

grant select, insert, update, delete on all tables in schema coterie to coterie_app;
grant usage on all sequences in schema coterie to coterie_app;
grant execute on all functions in schema coterie to coterie_app;
-- History is only ever added to
revoke update, delete on coterie.audit_logs, coterie.order_events, coterie.stock_movements from coterie_app;
revoke delete on coterie.dine_payments, coterie.refunds, coterie.dine_bills, coterie.dine_orders, coterie.order_items,
    coterie.register_sessions, coterie.cash_movements, coterie.supplier_payments, coterie.supplier_invoices from coterie_app;
