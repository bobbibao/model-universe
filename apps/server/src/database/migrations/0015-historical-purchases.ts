import type { IMigration } from '../migration.interface.js';

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(
    `
    ALTER TABLE loyalty.loyalty_claim
      ADD COLUMN IF NOT EXISTS product_name text,
      ADD COLUMN IF NOT EXISTS quantity integer,
      ADD COLUMN IF NOT EXISTS channel text,
      ADD COLUMN IF NOT EXISTS order_code text,
      ADD COLUMN IF NOT EXISTS transfer_code text,
      ADD COLUMN IF NOT EXISTS tracking_code text,
      ADD COLUMN IF NOT EXISTS awarded_points integer;
    UPDATE loyalty.loyalty_claim c SET awarded_points = e.balance_delta
      FROM loyalty.loyalty_ledger e WHERE c.awarded_points IS NULL AND c.status = 'approved'
      AND e.source_reference = 'historical:' || c.verified_reference;
    CREATE INDEX IF NOT EXISTS claim_reference ON loyalty.loyalty_claim (user_id, transaction_reference);
    CREATE INDEX IF NOT EXISTS claim_file_match ON media.media_object (sha256, record_id)
      WHERE purpose = 'loyalty_claim';
  `,
    { transaction },
  );
};
