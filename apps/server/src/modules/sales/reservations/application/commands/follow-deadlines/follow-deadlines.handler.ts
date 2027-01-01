import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { reservationDeadlineNearEvent } from '#events/reservations.events.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { DAY_MS } from '../../../domain/hold-terms.js';
import type { Hold } from '../../../domain/hold.entity.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { HoldChanger } from '../../services/hold.changer.js';

import { FollowDeadlinesCommand } from './follow-deadlines.command.js';

/** A reminder this many days before the deadline, the first one first. */
const REMINDER_DAYS = [3, 1] as const;

@CommandHandler(FollowDeadlinesCommand)
export class FollowDeadlinesHandler implements ICommandHandler<FollowDeadlinesCommand> {
  private readonly logger = new Logger(FollowDeadlinesHandler.name);

  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: HoldChanger,
    private readonly payments: PaymentsFacade,
  ) {}

  async execute(): Promise<void> {
    const now = new Date();
    for (const holdId of await this.holds.listDue(new Date(now.getTime() + REMINDER_DAYS[0] * DAY_MS)))
      try {
        await this.follow(holdId, now);
      } catch (error) {
        // The other holds are still followed; the next run tries this one again.
        this.logger.error({ err: error, holdId }, 'The deadline of a hold could not be followed');
      }
  }

  private async follow(holdId: number, now: Date): Promise<void> {
    const outcome = { isEnded: false };
    await this.changer.change({ holdId }, async (hold, transaction) => {
      const { isStockHeld, orderId } = hold.props;
      if (!isStockHeld || orderId !== null) return null;
      if (!hold.isExpired(now)) {
        await this.remind(hold, now, transaction);
        return null;
      }
      const { customerUserId: actorUserId, paidVnd: depositVnd } = hold.props;
      await this.changer.release(hold, 'expired', transaction);
      outcome.isEnded = true;
      return {
        actorUserId,
        action: 'hold_expired',
        reason: 'Elapsed hold released atomically; deposit remains a liability for review.',
        details: { actor: 'system', expiredAt: now.toISOString(), depositVnd },
      };
    });
    if (outcome.isEnded) await this.payments.cancelLinks({ type: 'reservation', id: holdId }, 'The hold expired.');
  }

  /** Once for each deadline and number of days; an extension brings new ones. */
  private async remind(hold: Hold, now: Date, transaction: ITransaction): Promise<void> {
    const { id: holdId, customerUserId, status, expiresAt } = hold.props;
    if (!expiresAt || (status !== 'holding' && status !== 'delivery_requested')) return;
    const days = REMINDER_DAYS.findLast((limit) => expiresAt.getTime() - now.getTime() <= limit * DAY_MS);
    if (days === undefined) return;
    const deadline = expiresAt.toISOString();
    const isSent = (await this.holds.listEvents(holdId, transaction)).some(
      ({ action, details }) =>
        action === 'deadline_reminder' && details.days === days && details.expiresAt === deadline,
    );
    if (isSent) return;
    const { remainingVnd } = hold;
    const details = { actor: 'system', days, expiresAt: deadline, remainingVnd };
    const reason = 'The customer was told that the deadline is near.';
    const event = { holdId, actorUserId: customerUserId, action: 'deadline_reminder', reason, details };
    await this.holds.addEvent(event, transaction);
    const near = { reservationId: holdId, customerUserId, days, expiresAt: deadline, remainingVnd };
    await this.events.publish([reservationDeadlineNearEvent.of(near)], { transaction });
  }
}
