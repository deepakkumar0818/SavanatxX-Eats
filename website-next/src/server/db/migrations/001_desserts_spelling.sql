-- Corrects the category "Deserts" to "Desserts". Changes only coterie.foods, and only that one column.
-- The website reads both spellings, so it works before and after this runs.
-- NOT applied to the live database yet.
begin;
update coterie.foods set category = 'Desserts' where lower(category) in ('desert', 'deserts', 'dessert');
commit;
