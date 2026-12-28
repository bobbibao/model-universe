-- Runs on the copy before its worker starts. The real shop goes on with the same customers, payments and parcels, so
-- nothing the copy does may reach them.
begin;
set local session_replication_role = replica;
-- The worker would ask payOS about them, and cancel a link that a customer has open.
update payments.payment_link set status = 'EXPIRED' where status in ('PENDING', 'PROCESSING');
-- Cancelling an order cancels its waybill at the carrier, unless the waybill is a made-up one.
update shipping.order_shipment set mode = 'simulate' where mode = 'live';
-- The groups follow the bot of the real shop, and the browsers its keys.
delete from notifications.push_subscription;
-- A transfer names the order it pays. Numbers of their own keep one for the copy from paying for an order of the shop.
select setval(pg_get_serial_sequence('orders."order"', 'id'), 900000);
select setval(pg_get_serial_sequence('checkout.checkout_session', 'id'), 900000);
select setval(pg_get_serial_sequence('reservations.reservation', 'id'), 900000);
commit;
