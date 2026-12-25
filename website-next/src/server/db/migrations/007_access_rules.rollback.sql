-- Takes the branch and permission rules away. The rule "website" of the first tables stays.
do $$
declare p record;
begin
    for p in select tablename, policyname from pg_policies
              where schemaname = 'coterie' and policyname in ('branch', 'may_read', 'may_add', 'may_change', 'may_delete')
    loop execute format('drop policy %I on coterie.%I', p.policyname, p.tablename); end loop;
end $$;
grant delete on coterie.dine_payments, coterie.dine_bills, coterie.dine_orders to coterie_app;
