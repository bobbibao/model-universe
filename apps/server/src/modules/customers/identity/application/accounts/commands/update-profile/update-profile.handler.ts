import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { profileCompletedEvent } from '#events/identity.events.js';
import type { Account } from '../../../../domain/accounts/account.entity.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { UpdateProfileCommand } from './update-profile.command.js';

@CommandHandler(UpdateProfileCommand)
export class UpdateProfileHandler implements ICommandHandler<UpdateProfileCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /**
   * A profile that is complete after the change is reported every time: whoever signed up with every field gets the
   * points for it with their first change.
   */
  execute({ userId, change }: UpdateProfileCommand): Promise<Account> {
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      if (!account) throw new NotFoundError('The account was not found.');
      account.changeProfile(change);
      const saved = await this.accounts.save(account, transaction);
      if (saved.isProfileComplete) await this.events.publish([profileCompletedEvent.of({ userId })], { transaction });
      return saved;
    });
  }
}
