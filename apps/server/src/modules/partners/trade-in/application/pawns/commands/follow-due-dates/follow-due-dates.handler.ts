import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { INewDomainEvent } from '#common/application/events/domain-event.interface.js';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { pawnDueEvent } from '#events/trade-in.events.js';
import { DAY_MS } from '../../../../domain/pawns/pawn-interest.policy.js';
import type { Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { FollowDueDatesCommand } from './follow-due-dates.command.js';

const REMINDERS = [
  { days: 10, stage: 'ten_days_left' },
  { days: 5, stage: 'five_days_left' },
] as const;
type DueStage = (typeof REMINDERS)[number]['stage'] | 'grace' | 'overdue_review';

@CommandHandler(FollowDueDatesCommand)
export class FollowDueDatesHandler implements ICommandHandler<FollowDueDatesCommand> {
  private readonly logger = new Logger(FollowDueDatesHandler.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async execute(): Promise<void> {
    const now = new Date();
    for (const id of await this.pawns.listDue(new Date(+now + REMINDERS[0].days * DAY_MS)))
      try {
        await this.unitOfWork.run((transaction) => this.follow(id, now, transaction));
      } catch (error) {
        // The other contracts are still followed; the next run tries this one again.
        this.logger.error('The due date of a contract could not be followed.', { contractId: id }, error);
      }
  }

  private async follow(id: number, now: Date, transaction: ITransaction): Promise<void> {
    const pawn = await this.pawns.lock(id, transaction);
    if (!pawn?.props.dueAt || !pawn.isRunning) return;
    const status = pawn.followDueDate(now);
    if (status) {
      await this.pawns.save(pawn, transaction);
      const { version, dueAt } = pawn.props;
      const details = { version, actor: 'system', status, dueAt, asOf: now.toISOString() };
      await this.pawns.addEvent({ requestId: id, actorUserId: null, action: 'deadline_state', details }, transaction);
    }
    const events: INewDomainEvent[] = [];
    if (status === 'DUE_GRACE' || status === 'OVERDUE_REVIEW')
      events.push(this.eventOf(pawn, status === 'DUE_GRACE' ? 'grace' : 'overdue_review'));
    for (const stage of pawn.props.status === 'active' ? await this.remind(pawn, now, transaction) : [])
      events.push(this.eventOf(pawn, stage));
    if (events.length > 0) await this.events.publish(events, { transaction });
  }

  /** Each reminder once for each due date; an extension brings new ones. */
  private async remind({ props }: Pawn, now: Date, transaction: ITransaction): Promise<DueStage[]> {
    const { id: requestId, dueAt, disbursedAt, version } = props;
    if (!dueAt || !disbursedAt) return [];
    const sent = (await this.pawns.listEvents(requestId, transaction)).filter(
      ({ action }) => action === 'due_reminder',
    );
    const stages: DueStage[] = [];
    for (const { days, stage } of REMINDERS) {
      const remindAt = new Date(+dueAt - days * DAY_MS);
      const isSent = sent.some(({ details }) => details.stage === stage && details.dueAt === dueAt.toISOString());
      if (remindAt > now || remindAt < disbursedAt || isSent) continue;
      const details = { version, stage, dueAt: dueAt.toISOString() };
      await this.pawns.addEvent({ requestId, actorUserId: null, action: 'due_reminder', details }, transaction);
      stages.push(stage);
    }
    return stages;
  }

  private eventOf({ props }: Pawn, stage: DueStage): INewDomainEvent {
    const { id: requestId, userId: customerUserId, version, dueAt } = props;
    if (!dueAt) throw new Error(`Contract ${requestId} has no due date.`);
    return pawnDueEvent.of({ requestId, customerUserId, version, dueAt: dueAt.toISOString(), stage });
  }
}
