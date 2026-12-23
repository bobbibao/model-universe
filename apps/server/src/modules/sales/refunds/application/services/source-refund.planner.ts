import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IPaidRecord, PaymentsFacade } from '../../../payments/index.js';
import {
  autoApproval,
  type IAutoApproval,
  type ISourceAccount,
  isWithinPolicy,
  type NoSourceAccountReason,
  REFUND_TO_SOURCE_POLICY,
  resolveSourceAccount,
  shopDayStart,
} from '../../domain/refund-to-source.policy.js';
import type { SourceRefundPurpose } from '../../domain/refund.entity.js';
import { type IPayoutGateway, PAYOUT_GATEWAY } from '../ports/payout-gateway.interface.js';
import { type IRefundOptions, REFUND_OPTIONS } from '../ports/refund-options.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../ports/refund.repository.interface.js';
import { RefundSourceRegistry } from './refund-source.registry.js';

export type NoSourceRefundReason = NoSourceAccountReason | 'no_customer' | 'nothing_owed' | 'cancellation_fee';

export type SourceRefundPlan =
  | {
      readonly isPossible: true;
      readonly amountVnd: number;
      readonly customerUserId: number;
      readonly account: ISourceAccount;
      /** What the policy may still approve today. */
      readonly dailyLeftVnd: number;
      /** `null`: a second person decides. */
      readonly autoApproval: IAutoApproval | null;
    }
  | { readonly isPossible: false; readonly amountVnd: number; readonly reason: NoSourceRefundReason };

const PAID_RECORD: Record<SourceRefundPurpose, IPaidRecord['type']> = {
  purchase_refund: 'order',
  hold_refund: 'reservation',
};

/** Whether the money can go back to the account that paid it: one rule for the refund and for its preview. */
@Injectable()
export class SourceRefundPlanner {
  constructor(
    private readonly payments: PaymentsFacade,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(PAYOUT_GATEWAY) private readonly payouts: IPayoutGateway,
    @Inject(REFUND_OPTIONS) private readonly options: IRefundOptions,
    private readonly sources: RefundSourceRegistry,
  ) {}

  /** Locks the record. Rejects with the reason of its module while nobody can refund it. */
  async plan(
    purpose: SourceRefundPurpose,
    entityId: number,
    now: Date,
    transaction: ITransaction,
  ): Promise<SourceRefundPlan> {
    const owed = await this.sources.source(purpose).lock(entityId, transaction);
    if (owed.refusal) throw owed.refusal;
    const { customerUserId, owedVnd: amountVnd } = owed;
    if (customerUserId === null) return { isPossible: false, amountVnd, reason: 'no_customer' };
    if (amountVnd < 1) return { isPossible: false, amountVnd: 0, reason: 'nothing_owed' };
    if (owed.hasDeduction) return { isPossible: false, amountVnd, reason: 'cancellation_fee' };

    const payments = await this.payments.listSources({ type: PAID_RECORD[purpose], id: entityId }, transaction);
    const account = resolveSourceAccount(payments, amountVnd);
    if (typeof account === 'string') return { isPossible: false, amountVnd, reason: account };

    const autoTodayVnd = await this.refunds.automaticVnd(shopDayStart(now), transaction);
    const isAutomatic = this.options.isAutomatic && this.payouts.isEnabled && isWithinPolicy(amountVnd, autoTodayVnd);
    return {
      isPossible: true,
      amountVnd,
      customerUserId,
      account,
      dailyLeftVnd: Math.max(0, REFUND_TO_SOURCE_POLICY.dailyCapVnd - autoTodayVnd),
      autoApproval: isAutomatic ? autoApproval(autoTodayVnd, now) : null,
    };
  }
}
