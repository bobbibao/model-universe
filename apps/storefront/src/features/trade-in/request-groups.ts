import type { BuybackSummary, PawnSummary } from './trade-in';

/** Whom a request waits for: the shop (`active`), the customer (`action_needed`), or nobody any more. */
export type RequestGroup = 'active' | 'action_needed' | 'completed' | 'closed';

const BUYBACK_GROUPS: Partial<Record<BuybackSummary['status'], RequestGroup>> = {
  ...{ need_more_evidence: 'action_needed', quoted: 'action_needed', awaiting_acceptance: 'action_needed' },
  ...{ returning: 'action_needed', completed: 'completed', cancelled: 'closed' },
};

export const buybackGroupOf = ({ status, tradeQuote }: BuybackSummary): RequestGroup => {
  const isOwed = tradeQuote?.status === 'accepted' && (tradeQuote.differenceVnd ?? 0) > 0;
  if (status === 'awaiting_payout' && isOwed) return 'action_needed';
  return BUYBACK_GROUPS[status] ?? 'active';
};

const PAWN_GROUPS: Partial<Record<PawnSummary['status'], RequestGroup>> = {
  ...{ quoted: 'action_needed', accepted: 'action_needed', DUE_GRACE: 'action_needed' },
  ...{ OVERDUE_REVIEW: 'action_needed', repaid: 'completed', returned: 'completed' },
  ...{ cancelled: 'closed', disposed: 'closed' },
};

export const pawnGroupOf = ({ status }: PawnSummary): RequestGroup => PAWN_GROUPS[status] ?? 'active';
