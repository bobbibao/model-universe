import { splitProfit } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { businessDay } from '#common/domain/business-day.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { type IKeyedRequest, requestIdentity } from '#common/domain/request-identity.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { AllocateProfitDto, AllocationDto, PayProfitDto } from '../dto/profit-week.dto.js';
import { ProfitAllocationModel } from '../models/profit-allocation.model.js';
import { ProfitPayoutModel } from '../models/profit-payout.model.js';
import { CapitalLock } from './capital.lock.js';
import { ProfitBook, type ProfitState } from './profit.book.js';

const known = <T>(found: T | undefined): T => {
  if (!found) throw new NotFoundError('It was not found.');
  return found;
};

/** How the owner divides the profit of a week, and what they took of their part. Neither is an expense of the shop. */
@Injectable()
export class ProfitAllocationsService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly lock: CapitalLock,
    private readonly book: ProfitBook,
  ) {}

  async get(id: number): Promise<AllocationDto> {
    return known((await this.book.read()).findAllocation(id));
  }

  /** Once for each week: a second time it is refused, so nothing enters the capital twice. */
  allocate(weekStart: string, share: AllocateProfitDto, actorUserId: number): Promise<AllocationDto> {
    const { reinvestBps, expectedEligibleVnd, note } = share;
    return this.unitOfWork.run(async (unit) => {
      const state = await this.lockedState(unit);
      const result = state.latestOf(weekStart);
      if (!result) throw new ConflictError('Close the week first.', { reason: 'WEEK_NOT_CLOSED' });
      if (state.allocationOf(weekStart))
        throw new ConflictError('The profit of this week is divided already.', { reason: 'WEEK_ALLOCATED' });
      const eligibleVnd = state.eligibleOf(weekStart) ?? 0;
      if (eligibleVnd === 0)
        throw new ConflictError('There is no profit to divide after the losses.', { reason: 'NOTHING_TO_ALLOCATE' });
      if (eligibleVnd !== expectedEligibleVnd)
        throw new ConflictError('The profit to divide changed. Look at the week again.', { reason: 'PROFIT_CHANGED' });

      const netProfitVnd = Number(result.netProfitVnd);
      const row = await ProfitAllocationModel.create(
        {
          ...{ weeklyProfitId: result.id as number, weekStart, netProfitVnd, eligibleVnd, reinvestBps, note },
          ...{ lossOffsetVnd: netProfitVnd - eligibleVnd, ...splitProfit(eligibleVnd, reinvestBps) },
          ...{ reversesId: null, actorUserId },
        },
        { transaction: toSequelizeTransaction(unit) },
      );
      return this.finish(unit, row.id as number, actorUserId, 'capital.allocateProfit');
    });
  }

  /** Before the week is closed or divided anew. Money that was taken comes back first. */
  reverse(id: number, note: string, actorUserId: number): Promise<AllocationDto> {
    return this.unitOfWork.run(async (unit) => {
      const allocation = known((await this.lockedState(unit)).findAllocation(id));
      if (allocation.isReversed)
        throw new ConflictError('It was taken back already.', { reason: 'ALLOCATION_ALREADY_REVERSED' });
      if (allocation.paidVnd !== 0)
        throw new ConflictError('Take back what was paid of it first.', { reason: 'PROFIT_PAID' });
      const transaction = toSequelizeTransaction(unit);
      const original = await ProfitAllocationModel.findByPk(id, { transaction, rejectOnEmpty: true });
      const { weeklyProfitId, weekStart, reinvestBps } = original;
      await ProfitAllocationModel.create(
        {
          ...{ weeklyProfitId, weekStart, reinvestBps, note, reversesId: id, actorUserId },
          netProfitVnd: -allocation.netProfitVnd,
          lossOffsetVnd: -allocation.lossOffsetVnd,
          eligibleVnd: -allocation.eligibleVnd,
          reinvestVnd: -allocation.reinvestVnd,
          withdrawVnd: -allocation.withdrawVnd,
        },
        { transaction },
      );
      return this.finish(unit, id, actorUserId, 'capital.reverseAllocation');
    });
  }

  /** The owner takes a part of what is theirs. Without enough money in the shop it goes on waiting. */
  pay(id: number, payout: PayProfitDto, request: IKeyedRequest): Promise<AllocationDto> {
    const { amountVnd, fundBalanceVnd, paidOn, paymentMethod, note } = payout;
    return this.writePayout(request, { allocationId: id, ...payout }, (state) => {
      const allocation = known(state.findAllocation(id));
      if (allocation.isReversed)
        throw new ConflictError('It was taken back.', { reason: 'ALLOCATION_ALREADY_REVERSED' });
      if (amountVnd > allocation.pendingVnd)
        throw new ConflictError('That is more than what waits to be paid.', { reason: 'PAYOUT_TOO_LARGE' });
      if (amountVnd > fundBalanceVnd)
        throw new ConflictError('The shop does not have that much money.', { reason: 'FUND_TOO_LOW' });
      if (paidOn < allocation.weekStart || paidOn > businessDay(new Date()))
        throw new InvalidRequestError('Choose a day between that week and today.', { reason: 'WRONG_PAYMENT_DAY' });
      return {
        allocationId: id,
        amountVnd,
        fundBeforeVnd: fundBalanceVnd,
        paidOn,
        paymentMethod,
        note,
        reversesId: null,
      };
    });
  }

  /** On the day of the payment. */
  reversePayout(id: number, payoutId: number, note: string, request: IKeyedRequest): Promise<AllocationDto> {
    return this.writePayout(request, { reversesId: payoutId, note }, (state) => {
      const payout = known(state.findAllocation(id)?.payouts.find((paid) => paid.id === payoutId));
      if (payout.reversesId !== null)
        throw new InvalidRequestError('Only an original entry can be taken back.', { reason: 'ENTRY_IS_REVERSAL' });
      if (payout.isReversed)
        throw new ConflictError('The payment was taken back already.', { reason: 'ENTRY_ALREADY_REVERSED' });
      const { paidOn, paymentMethod } = payout;
      const entry = { allocationId: id, amountVnd: -payout.amountVnd, fundBeforeVnd: null };
      return { ...entry, paidOn, paymentMethod, note, reversesId: payoutId };
    });
  }

  private writePayout(
    request: IKeyedRequest,
    content: object,
    check: (state: ProfitState) => Readonly<{ allocationId: number; reversesId: number | null }>,
  ): Promise<AllocationDto> {
    const identity = requestIdentity(request, content);
    return this.unitOfWork.run(async (unit) => {
      const state = await this.lockedState(unit);
      const earlier = state.payoutByKey(identity.requestKey);
      if (earlier && earlier.requestDigest !== identity.requestDigest)
        throw new ConflictError('This key was used for another payment.', { reason: 'REQUEST_KEY_REUSED' });
      if (earlier) return known(state.findAllocation(earlier.allocationId));
      const entry = check(state);
      const { actorUserId } = request;
      await ProfitPayoutModel.create(
        { ...entry, ...identity, actorUserId },
        { transaction: toSequelizeTransaction(unit) },
      );
      const action = entry.reversesId === null ? 'capital.payProfit' : 'capital.reversePayout';
      return this.finish(unit, entry.allocationId, actorUserId, action);
    });
  }

  private async lockedState(unit: ITransaction): Promise<ProfitState> {
    await this.lock.take(unit);
    return this.book.read(unit);
  }

  /** The allocation as it is now, which the audit log keeps too. */
  private async finish(unit: ITransaction, id: number, actorUserId: number, action: string): Promise<AllocationDto> {
    const allocation = known((await this.book.read(unit)).findAllocation(id));
    const { weekStart, eligibleVnd, reinvestVnd, withdrawVnd, paidVnd, isReversed } = allocation;
    const details = { weekStart, eligibleVnd, reinvestVnd, withdrawVnd, paidVnd, isReversed };
    await this.auditLog.record({ actorUserId, action, entityType: 'profit_allocation', entityId: id, details }, unit);
    return allocation;
  }
}
