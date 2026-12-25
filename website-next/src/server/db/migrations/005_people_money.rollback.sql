alter table coterie.cash_movements drop constraint cash_movements_expense;
drop trigger web_order_points on coterie.orders;
drop function coterie.web_order_points(), coterie.points_per_100();
drop table coterie.expenses, coterie.leave_requests, coterie.attendance, coterie.roster, coterie.shifts, coterie.feedback, coterie.loyalty_transactions;
