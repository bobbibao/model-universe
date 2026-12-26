import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { CollectionRecorder } from '../../services/collection.recorder.js';
import { RecordCollectionCommand } from './record-collection.command.js';

@CommandHandler(RecordCollectionCommand)
export class RecordCollectionHandler implements ICommandHandler<RecordCollectionCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly recorder: CollectionRecorder,
  ) {}

  execute({ orderId, actorUserId, money }: RecordCollectionCommand): Promise<void> {
    return this.unitOfWork.run((transaction) => this.recorder.record(orderId, actorUserId, money, transaction));
  }
}
