import type { Client } from 'pg';

/**
 * What each approved claim of an old purchase gave, which only the ledger of the old shop says. Without it a later
 * correction by an admin would give all the points a second time.
 */
export async function fillClaimPoints(target: Client): Promise<void> {
  await target.query(`
    update loyalty.loyalty_claim claim set awarded_points = entry.balance_delta
      from loyalty.loyalty_ledger entry
     where claim.status = 'approved' and entry.source_reference = 'historical:' || claim.verified_reference`);
}
