import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { AdPlatformName } from '../../../../domain/shared/capability.js';
import { PlatformError } from '../../../../domain/shared/platform.error.js';
import { CONVERSION_ACCOUNTS, type ConversionAccounts } from '../../ports/conversion-account.interface.js';
import {
  CONVERSION_REPOSITORY,
  type IConversionRepository,
  type IWaitingConversion,
} from '../../ports/conversion.repository.interface.js';
import { SendConversionsCommand } from './send-conversions.command.js';

const BATCH = 100;
/** The platforms take purchases for days, but bid on those of today. */
const GIVEN_UP_AFTER_MS = 24 * 3_600_000;

@CommandHandler(SendConversionsCommand)
export class SendConversionsHandler implements ICommandHandler<SendConversionsCommand> {
  private readonly logger = new Logger(SendConversionsHandler.name);

  constructor(
    @Inject(CONVERSION_ACCOUNTS) private readonly accounts: ConversionAccounts,
    @Inject(CONVERSION_REPOSITORY) private readonly conversions: IConversionRepository,
  ) {}

  /** A platform that does not answer is asked again in a minute, and does not hold up the others. */
  async execute(): Promise<void> {
    const silent = new Set<AdPlatformName>();
    for (const conversion of await this.conversions.listWaiting(BATCH)) {
      if (silent.has(conversion.platform)) continue;
      if (!(await this.send(conversion))) silent.add(conversion.platform);
    }
  }

  /** `false` while it still waits. */
  private async send({ id, orderId, platform, event, notedAt }: IWaitingConversion): Promise<boolean> {
    const account = this.accounts.get(platform);
    if (!account) {
      await this.conversions.settle(id, 'failed', 'The account is not connected any more.');
      return true;
    }
    try {
      await account.send(event);
    } catch (error) {
      if (!(error instanceof PlatformError)) throw error;
      const isLate = Date.now() - notedAt.getTime() > GIVEN_UP_AFTER_MS;
      if (error.isRetryable && !isLate) {
        await this.conversions.settle(id, 'waiting', error.message);
        return false;
      }
      this.logger.warn(`The purchase of order ${orderId} was not taken: ${error.message}`);
      await this.conversions.settle(id, 'failed', error.message);
      return true;
    }
    await this.conversions.settle(id, 'sent');
    return true;
  }
}
