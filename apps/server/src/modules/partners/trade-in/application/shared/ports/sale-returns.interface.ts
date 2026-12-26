import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ISaleRecords } from '../../../domain/pawns/pawn-disposal.policy.js';

/** What trade-in needs of returns: whether something of an order may still come back, and the money that did. */
export interface ISaleReturns {
  findOfOrder(orderId: number, transaction?: ITransaction): Promise<Pick<ISaleRecords, 'hasOpenReturn' | 'refunds'>>;
}
