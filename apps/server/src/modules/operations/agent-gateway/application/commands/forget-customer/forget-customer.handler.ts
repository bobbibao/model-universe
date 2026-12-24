import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
} from '../../ports/customer-memory.repository.interface.js';
import { ForgetCustomerCommand } from './forget-customer.command.js';

@CommandHandler(ForgetCustomerCommand)
export class ForgetCustomerHandler implements ICommandHandler<ForgetCustomerCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly repository: ICustomerMemoryRepository,
  ) {}

  async execute({ userId, factId }: ForgetCustomerCommand): Promise<void> {
    if (factId === null) await this.unitOfWork.run((transaction) => this.repository.removeAll(userId, transaction));
    else if (!(await this.repository.removeFact(userId, factId)))
      throw new NotFoundError('The assistant remembers no such thing.');
  }
}
