-- Puts the old spelling back. Before the change every dessert was saved as "Deserts".
begin;
update coterie.foods set category = 'Deserts' where category = 'Desserts';
commit;
