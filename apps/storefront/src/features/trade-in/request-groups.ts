import type { BuybackSummary, PawnSummary } from './trade-in';

/** Whom a request waits for: the shop (`active`), the customer (`action_needed`), or nobody any more. */
export type RequestGroup = 'active' | 'action_needed' | 'completed' | 'closed';

const BUYBACK_GROUPS: Partial<Record<BuybackSummary['status'], RequestGroup>> = {
  ...{ need_more_evidence: 'action_needed', quoted: 'action_needed', awaiting_acceptance: 'action_needed' },
  ...{ returning: 'action_needed', completed: 'completed', cancelled: 'closed' },
};

/** On the page of one service the state alone decides. */
export const buybackStatusGroup = (status: BuybackSummary['status']): RequestGroup =>
  BUYBACK_GROUPS[status] ?? 'active';

/** Among all services a trade also waits for the customer while they owe the difference. */
export const buybackGroupOf = ({ status, tradeQuote }: BuybackSummary): RequestGroup => {
  const isOwed = tradeQuote?.status === 'accepted' && (tradeQuote.differenceVnd ?? 0) > 0;
  return status === 'awaiting_payout' && isOwed ? 'action_needed' : buybackStatusGroup(status);
};

const PAWN_GROUPS: Partial<Record<PawnSummary['status'], RequestGroup>> = {
  ...{ quoted: 'action_needed', accepted: 'action_needed', DUE_GRACE: 'action_needed' },
  ...{ OVERDUE_REVIEW: 'action_needed', repaid: 'completed', returned: 'completed' },
  ...{ cancelled: 'closed', disposed: 'closed' },
};

export const pawnGroupOf = ({ status }: PawnSummary): RequestGroup => PAWN_GROUPS[status] ?? 'active';
