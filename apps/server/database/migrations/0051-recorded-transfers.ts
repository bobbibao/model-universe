import type { IMigration } from '../migration.interface.js';

// One bank reference is one movement of real money, whichever module recorded it. This view is how `payments` checks
// all ledgers at once; each module still writes only its own. A new ledger joins the view in its own migration.
const VIEW = `
create or replace view payments.recorded_transfer as
  select order_id, kind::text as kind, amount_vnd::bigint as amount_vnd, external_reference::text as external_reference
    from payments.order_prepayment
  union all
  select order_id, 'collection', amount_vnd, external_reference from payments.order_receipt
  union all
  select null, 'other', merchandise_vnd + shipping_vnd + tax_vnd, external_reference from payments.order_refund
  union all
  -- A forfeited deposit moves no money; its reference is not a bank's.
  select null, 'other', amount_vnd, external_reference from reservations.reservation_payment where kind <> 'forfeit'
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.buyback_payout
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.pawn_payment
  union all
  select null, 'other', amount_vnd, external_reference from trade_in.pawn_disposal_entry
    where external_reference is not null
  union all
  select null, 'other', amount_vnd, external_reference from marketplace.partner_guarantee_payment;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(VIEW, { transaction });
};
