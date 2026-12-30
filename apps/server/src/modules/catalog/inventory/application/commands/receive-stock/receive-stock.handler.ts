import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { StockReceiver } from '../../services/stock.receiver.js';
import { ReceiveStockCommand } from './receive-stock.command.js';

@CommandHandler(ReceiveStockCommand)
export class ReceiveStockHandler implements ICommandHandler<ReceiveStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly receiver: StockReceiver,
  ) {}

  execute({ receipt, createdByUserId, requestKey }: ReceiveStockCommand): Promise<number> {
    return this.unitOfWork.run((transaction) =>
      this.receiver.receive(receipt, { createdByUserId, requestKey }, transaction),
    );
  }
}
