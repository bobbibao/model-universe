import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { tradeInRequestedEvent } from '#events/trade-in.events.js';
import { estimatePawn } from '../../../../domain/pawns/pawn-interest.policy.js';
import { Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { ConditionsFacade } from '../../../../../../catalog/conditions/index.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../ports/pawn.repository.interface.js';
import { ConditionCaseResolver } from '../../../condition-cases/services/condition-case.resolver.js';
import { UnitPhotosBinder } from '../../../units/services/unit-photos.binder.js';
import { SubmitPawnCommand } from './submit-pawn.command.js';

@CommandHandler(SubmitPawnCommand)
export class SubmitPawnHandler implements ICommandHandler<SubmitPawnCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
    private readonly conditions: ConditionsFacade,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly resolver: ConditionCaseResolver,
    private readonly photos: UnitPhotosBinder,
  ) {}

  execute({ userId, requestKey, input }: SubmitPawnCommand): Promise<number> {
    const requestDigest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    return this.unitOfWork.run(async (transaction) => {
      const known = await this.pawns.findByKey(userId, requestKey, transaction);
      if (known) {
        known.assertSameRequest({ requestDigest });
        return known.props.id;
      }
      const { asset, evidenceIds } = input;
      const { conditionCase, conditionCaseStatus, referenceProductId, referenceCondition } =
        await this.resolver.resolve(input, transaction);
      const webQuote = estimatePawn(conditionCase?.salePriceVnd ?? null, Boolean(conditionCase?.approvedAt));
      const id = await this.pawns.nextId(transaction);
      await this.photos.bind(evidenceIds, userId, { service: 'pawn', entityId: id }, transaction);
      const unit = { asset, conditionCase, conditionCaseStatus, referenceProductId, referenceCondition };
      const pawn = Pawn.submit(id, { userId, requestKey, requestDigest, ...unit, webQuote }, new Date());
      await this.pawns.add(pawn, transaction);
      if (conditionCase)
        await this.conditions.remember(conditionCase.conditionNodeIds, { type: 'pawn', id }, transaction);

      const { version } = pawn.props;
      const details = { version, asset, conditionCase, webQuote };
      await this.pawns.addEvent({ requestId: id, actorUserId: userId, action: 'submitted', details }, transaction);
      const requested = tradeInRequestedEvent.of({
        service: 'pawn',
        requestId: id,
        customerUserId: userId,
        version,
        modelName: asset.name,
        needsConditionDecision: conditionCaseStatus === 'pending',
        tradeProductId: null,
        isEvidenceMissing: false,
      });
      await this.events.publish([requested], { transaction });
      return id;
    });
  }
}
