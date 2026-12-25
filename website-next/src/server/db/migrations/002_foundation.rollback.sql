drop table coterie.audit_logs, coterie.settings, coterie.counters, coterie.idempotency_keys, coterie.role_permissions;
drop table coterie.employees, coterie.roles, coterie.branches, coterie.restaurants;
drop function coterie.next_number(text, text), coterie.no_change(), coterie.touch(), coterie.in_branch(text), coterie.may(text),
    coterie.this_staff(), coterie.this_branch();
