-- A made-up old shop for infra/rehearse.sh, in the tables of old-shop.sql: `scale` times 1,000 customers, 500 products
-- and 5,000 orders with what belongs to them. The first rows are the ones the browser looks at. Every person, amount and
-- address is invented. psql variables: scale, password (of everybody).
create extension if not exists pgcrypto;
begin;

insert into "user" (id, email, "passwordHash", "firstName", "lastName", phone, address, role, "commerceScopes", "createdAt", "updatedAt")
select n, case n when 1 then 'old-admin@test.example' when 2 then 'old-customer@test.example' else 'customer' || n || '@test.example' end,
  hash, case n when 1 then 'Chủ' else 'Lan' || n end, 'Trần', '09' || lpad(n::text, 8, '0'), n || ' Đường Thử',
  (case n when 1 then 'ADMIN' else 'USER' end)::enum_user_role,
  case n when 1 then '["finance", "compliance"]' else '[]' end::jsonb, now() - interval '400 days', now() - interval '30 days'
from generate_series(1, 2 + 1000 * :scale) n, (select crypt(:'password', gen_salt('bf', 10)) as hash) secret;

insert into commerce_policy (id, name, version, settings, "approvedByUserId", reason, "createdAt")
values (1, 'loyalty', 1, '{"stacking": "v6.2", "rewardTable": "source_shared_v1", "lifetimeRefund": "reverse_earned",
  "refundRounding": "cumulative_net", "returnControlDays": 0, "voucherExpiryDays": 30}', 1, 'Chính sách thử', now() - interval '400 days');

insert into category (id, name, slug, "createdAt", "updatedAt") values (1, 'Gunpla thử', 'gunpla-thu', now(), now());
insert into product (id, uuid, slug, name, sku, "brandName", price, "importPrice", stock, "imageUrl", "categoryId", "createdAt", "updatedAt")
select n, gen_random_uuid(), 'mo-hinh-thu-' || n, 'Mô hình thử ' || n, 'TEST-' || n, 'Hãng thử', 100000 + n % 50 * 10000,
  50000 + n % 50 * 5000, 10 + n % 7, '/uploads/products/p' || n || '.webp', 1, now() - interval '300 days', now() - interval '1 day'
from generate_series(1, 500 * :scale) n;

insert into customer_address (id, "userId", label, "requestKey", shipping, "createdAt", "updatedAt")
select n, n + 1, 'Nhà ' || n, gen_random_uuid(), jsonb_build_object('recipientName', 'Trần Lan' || n + 1, 'phone', '0901234567',
  'address', n || ' Đường Cũ', 'ward', 'Phường Thử', 'district', 'Quận Thử', 'city', 'Hà Nội', 'note', null), now(), now()
from generate_series(1, 1000 * :scale) n;

-- Order 1 was delivered and paid, order 2 was cancelled and its deposit is still to be paid back.
create temporary table made_order as
select n as id, case when n <= 2 then 2 else 3 + n % (1000 * :scale) end as user_id, 1 + n % (500 * :scale) as product_id,
  1 + n % 2 as quantity, now() - interval '200 days' + n * interval '190 days' / (5000 * :scale) as at,
  case when n = 2 or n % 10 = 3 then 'CANCELLED' when n % 20 = 5 then 'PROCESSING' when n % 20 = 6 then 'SHIPPED' else 'DELIVERED' end as status
from generate_series(1, 5000 * :scale) n;
insert into "order" (id, "userId", status, "paymentStatus", subtotal, total, "paymentPlan", "upfrontDueVnd", "prepaidVnd", "recipientName",
  phone, address, city, "confirmedAt", "deliveredAt", "cancelledAt", "createdAt", "updatedAt")
select made.id, user_id, status::enum_order_status, (case status when 'DELIVERED' then 'PAID' else 'PENDING' end)::"enum_order_paymentStatus",
  price * quantity, price * quantity, case made.id when 2 then 'deposit' end, case made.id when 2 then 50000 else 0 end,
  case made.id when 2 then 50000 else 0 end, 'Trần Lan' || user_id, '0901234567', made.id || ' Đường Cũ', 'Hà Nội', at,
  case status when 'DELIVERED' then at + interval '3 days' end, case status when 'CANCELLED' then at + interval '1 day' end, at, at
from made_order made join product on product.id = product_id;
insert into order_item (id, "orderId", "productId", "productName", "imageUrl", quantity, "unitPrice", "createdAt", "updatedAt")
select made.id, made.id, product_id, name, "imageUrl", quantity, price, at, at from made_order made join product on product.id = product_id;
insert into order_receipt ("orderId", "confirmedByUserId", "amountVnd", "externalReference", reason, "createdAt")
select id, 1, total, 'FT-TEST-' || id, 'Đã thu', "deliveredAt" from "order" where status = 'DELIVERED' order by id;
insert into order_prepayment ("orderId", "actorUserId", kind, "amountVnd", "externalReference", reason, "createdAt")
select id, 1, 'receipt', "prepaidVnd", 'FT-TEST-COC-' || id, 'Đã nhận cọc', "createdAt" from "order" where "prepaidVnd" > 0;
-- The refund of order 2 waits for a second person.
insert into money_operation (purpose, "entityId", "amountVnd", "requestedBy", "requestKey", "requestDigest", details, "createdAt", "updatedAt")
select 'purchase_refund', id, "prepaidVnd", 1, 'refund-' || id, md5(id::text), jsonb_build_object('reason', 'Khách hủy đơn thử', 'account',
  '{"bank": "970436", "holder": "TRAN LAN", "number": "0000000002"}'::jsonb, 'accountHash', md5('account'), 'history',
  jsonb_build_array(jsonb_build_object('at', now(), 'by', 1, 'action', 'requested'))), now(), now()
from "order" where id = 2;
insert into loyalty_ledger ("userId", "actorUserId", "sourceReference", kind, "balanceDelta", "lifetimeDelta", "policyVersion", reason, "createdAt")
select "userId", 1, 'order:' || id, 'earn', case id when 1 then 1234 else 10 end, case id when 1 then 1234 else 10 end, 1, 'Tích điểm thử', "deliveredAt"
from "order" where status = 'DELIVERED' order by id;

insert into return_request (id, "orderId", "userId", status, "createdAt", "updatedAt")
select n, 7 + n * 20, "userId", 'REQUESTED', now() - interval '2 days', now() - interval '2 days'
from generate_series(1, 200 * :scale) n join "order" on "order".id = 7 + n * 20;
insert into return_item ("returnRequestId", "orderItemId", quantity, reason, "createdAt", "updatedAt")
select id, "orderId", 1, 'defective', "createdAt", "createdAt" from return_request order by id;

insert into reservation (id, "userId", "productId", "productName", "imageUrl", quantity, "unitPriceVnd", "totalVnd", "paidVnd", status,
  "startedAt", "expiresAt", "inventoryAllocated", "requestKey", "policyVersion", "ruleVersion", "originalMerchandiseVnd", "modelSnapshot",
  "createdAt", "updatedAt")
select n, n + 1, product.id, name, "imageUrl", 1, price, price, price / 2, 'holding', now() - interval '1 day', now() + interval '24 days', true,
  gen_random_uuid(), 1, 'hold-deposit-2026-10-28', price, jsonb_build_object('sku', sku, 'scale', null, 'condition', 'new', 'modelCode', null,
  'partnerId', null, 'itemTypeKey', 'new', 'modelFamilyId', null, 'conditionLabels', '[]'::jsonb, 'conditionNodeIds', '[]'::jsonb,
  'financeListUnitVnd', price), now() - interval '1 day', now() - interval '1 day'
from generate_series(1, 200 * :scale) n join product on product.id = n;
insert into reservation_payment ("reservationId", "confirmedByUserId", "amountVnd", "externalReference", reason, "createdAt", "updatedAt")
select id, 1, "paidVnd", 'FT-TEST-GIU-' || id, 'Đã nhận cọc', "startedAt", "startedAt" from reservation order by id;

insert into pawn_contract (id, "userId", "requestKey", "requestDigest", status, asset, terms, governance, "contractReference", "contractEvidenceIds",
  "custodyAt", "custodyReference", "disbursedAt", "dueAt", "createdAt", "updatedAt")
select n, n + 1, gen_random_uuid(), md5(n::text), 'active',
  jsonb_build_object('name', 'Món cầm cố thử ' || n, 'version', 'Bản thử', 'modelCode', 'TEST-' || n, 'boxCondition', 'Đủ hộp', 'assemblyState',
    'unassembled', 'accessories', 'Đủ', 'defects', 'Không', 'repairHistory', 'Không'),
  '{"termDays": 30, "appraisalVnd": 2000000, "principalVnd": 1000000, "policyVersion": 1, "contractText": "Hợp đồng thử", "disposalAfterGrace": true,
    "policy": {"dayCount": "completed_days", "rounding": "ceil", "graceDays": 7, "legalMode": "approved", "legalReference": "TEST",
      "legalApprovedBy": 1, "interestStopEvent": "asset_handback", "dailyRateBasisPoints": 30}}',
  '{}', 'HD-TEST-' || n, jsonb_build_array(n), now() - interval '6 days', 'KHO-TEST-' || n, now() - interval '5 days',
  now() + interval '25 days', now() - interval '7 days', now() - interval '5 days'
from generate_series(1, 100 * :scale) n;
insert into pawn_payment ("pawnContractId", "actorUserId", kind, "amountVnd", "principalVnd", "interestVnd", "externalReference", reason, "createdAt", "updatedAt")
select id, 1, 'disbursement', 1000000, 1000000, 0, 'FT-TEST-CAM-' || id, 'Đã giải ngân', "disbursedAt", "disbursedAt" from pawn_contract order by id;
-- infra/rehearse.sh writes the files with exactly this name and content.
insert into commerce_evidence (id, "ownerUserId", purpose, "entityId", "diskKey", "originalName", "mimeType", "sizeBytes", sha256, "createdAt")
select n, n + 1, 'pawn', n, md5('evidence ' || n)::uuid || '.png', 'giay-to-' || n || '.png', 'image/png', length(content),
  encode(sha256(convert_to(content, 'UTF8')), 'hex'), now()
from generate_series(1, 100 * :scale) n, lateral (select 'evidence ' || n as content) made;

-- One message in a hundred was still waiting when the shop closed.
insert into notification_delivery ("scheduledAt", channel, "sourceType", "sourceId", recipient, subject, body, status, "attemptCount", "createdAt", "updatedAt")
select now() - interval '1 hour', 'email', 'customer_notification', n, 'customer' || n || '@test.example', 'Thư thử', '<p>Thư thử</p>',
  case n % 100 when 0 then 'pending' else 'sent' end, sign(n % 100), now(), now()
from generate_series(1, 5000 * :scale) n;
insert into recommendation_event ("userId", "sessionKey", "eventType", "productId", "createdAt", "updatedAt")
select 3 + n % (1000 * :scale), md5(n::text), 'view', 1 + n % (500 * :scale), now() - n % 90 * interval '1 day', now()
from generate_series(1, 20000 * :scale) n;

do $$
declare part record;
begin
  for part in
    select table_name, column_name, pg_get_serial_sequence(format('public.%I', table_name), column_name) as sequence
    from information_schema.columns where table_schema = 'public' and column_default like 'nextval%'
  loop
    execute format('select setval(%L, (select max(%I) from %I)) where exists (select from %I)', part.sequence, part.column_name, part.table_name, part.table_name);
  end loop;
end $$;
commit;
