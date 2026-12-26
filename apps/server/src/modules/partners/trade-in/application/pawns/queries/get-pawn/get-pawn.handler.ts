import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { RefundsFacade } from '../../../../../../sales/refunds/index.js';
import { interestByDays, owedAfterDaysVnd } from '../../../../domain/pawns/pawn-interest.policy.js';
import { type IPawnBalance, type IPawnPayment, type Pawn, pawnCode } from '../../../../domain/pawns/pawn.entity.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { type ITradeInOptions, TRADE_IN_OPTIONS } from '../../../shared/ports/trade-in-options.interface.js';
import { DisposalReader, type IDisposalSummary } from '../../services/disposal.reader.js';
import { type IPawnView, toPawnSummary } from '../pawn.view.js';
import { GetPawnQuery } from './get-pawn.query.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';

const simulationOf = ({ props: { terms } }: Pawn): IPawnView['simulation'] => {
  if (!terms) return null;
  const { principalVnd, termDays: days, policy } = terms;
  const { dailyRateBasisPoints: rateDailyBasisPoints } = policy;
  const owedVnd = rateDailyBasisPoints === 0 ? principalVnd : owedAfterDaysVnd(principalVnd, days);
  return { rateDailyBasisPoints, principalVnd, days, owedVnd, interestVnd: owedVnd - principalVnd };
};

/** After a disposal the ledger of the disposal says what is still owed. */
const balanceOf = (
  pawn: Pawn,
  payments: readonly IPawnPayment[],
  disposal: IDisposalSummary | null,
  asOf: Date,
): IPawnBalance => {
  const { terms, disbursedAt, disposalSettledAt } = pawn.props;
  if (!disposal || !terms || !disbursedAt) return pawn.balance(payments, asOf);
  const { proceedsVnd, costsVnd, repaymentsVnd, surplusPaidVnd, remainingVnd } = disposal;
  return {
    asOf,
    ...interestByDays(terms.principalVnd, terms.policy, disbursedAt, disposalSettledAt ?? asOf),
    collectedVnd: proceedsVnd - costsVnd + repaymentsVnd - surplusPaidVnd,
    remainingVnd,
  };
};

@QueryHandler(GetPawnQuery)
export class GetPawnHandler implements IQueryHandler<GetPawnQuery> {
  constructor(
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(TRADE_IN_OPTIONS) private readonly options: ITradeInOptions,
    private readonly disposals: DisposalReader,
    private readonly refunds: RefundsFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ requestId, ownerUserId }: GetPawnQuery): Promise<IPawnView> {
    const isForAdmin = ownerUserId === undefined;
    const pawn = await this.pawns.find(requestId);
    if (!pawn || (!isForAdmin && pawn.props.userId !== ownerUserId))
      throw new NotFoundError('Pawn contract not found.');
    const { userId, extensionRequest } = pawn.props;
    const [events, evidence, payments, disposal, settlementEvidence, refunds] = await Promise.all([
      this.pawns.listEvents(requestId),
      this.evidence.list({ purpose: 'pawn', entityId: requestId }, userId),
      this.pawns.listPayments(requestId),
      this.disposals.summary(pawn),
      this.evidence.list({ purpose: 'pawn_settlement', entityId: requestId }),
      this.refunds.list('pawn_credit_refund', requestId),
    ]);
    const now = new Date();
    const balance = balanceOf(pawn, payments, disposal, now);
    const isOwed = pawn.isRunning && balance.remainingVnd > 0;
    return {
      ...toPawnSummary(pawn, now),
      events,
      evidence,
      payments,
      balance,
      simulation: simulationOf(pawn),
      extensionRequest: extensionRequest && {
        ...extensionRequest,
        creditReceivedVnd: pawn.extensionCredit(payments),
      },
      redeemTransfer: isOwed
        ? { amountVnd: balance.remainingVnd, memo: pawnCode(requestId), account: this.options.receivingAccount }
        : null,
      disposal: disposal && { ...disposal, evidence: settlementEvidence },
      refunds: refunds.map(({ id, status, amountVnd, createdAt }) => ({ id, status, amountVnd, createdAt })),
      ...(isForAdmin && { customer: await this.identity.findContact(userId) }),
    };
  }
}
