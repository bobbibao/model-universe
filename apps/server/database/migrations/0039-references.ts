import type { IMigration } from '../migration.interface.js';

// These tables come before the ones they point at, so their references are added last.
const REFERENCES = [
  `alter table products.product add constraint product_partner_id_history_fk
     foreign key (partner_id) references marketplace.partner_profile (id) on delete restrict on update restrict`,
  `alter table products.product add constraint product_supplier_id_fkey
     foreign key (supplier_id) references inventory.supplier (id) on delete restrict on update cascade`,
  `alter table products.listing_qc_review add constraint listing_qc_review_buyback_request_id_history_fk
     foreign key (buyback_request_id) references trade_in.buyback_request (id) on delete restrict on update restrict`,
  `alter table payments.order_prepayment add constraint order_prepayment_order_history_fk
     foreign key (order_id) references orders."order" (id) on delete restrict on update restrict`,
  `alter table payments.order_prepayment add constraint order_prepayment_actor_history_fk
     foreign key (actor_user_id) references identity."user" (id) on delete restrict on update restrict`,
  `alter table payments.order_receipt add constraint order_receipt_order_history_fk
     foreign key (order_id) references orders."order" (id) on delete restrict on update restrict`,
  `alter table payments.order_receipt add constraint order_receipt_actor_history_fk
     foreign key (actor_user_id) references identity."user" (id) on delete restrict on update restrict`,
];

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  // PostgreSQL has no `add constraint if not exists`; a second run finds the constraint and leaves it alone.
  const statements = REFERENCES.map(
    (reference) => `do $$ begin ${reference}; exception when duplicate_object then null; end $$;`,
  );
  await sequelize.query(statements.join('\n'), { transaction });
};
