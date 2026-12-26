import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError } from '#common/domain/errors.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../ports/carrier-gateway.interface.js';
import { type IShippingOptions, SHIPPING_OPTIONS } from '../../../settings/ports/shipping-options.interface.js';
import { RegisterWebhookCommand } from './register-webhook.command.js';

@CommandHandler(RegisterWebhookCommand)
export class RegisterWebhookHandler implements ICommandHandler<RegisterWebhookCommand> {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
  ) {}

  async execute(): Promise<void> {
    const { webhookUrl } = this.options;
    if (!this.carriers.isEnabled || !webhookUrl?.startsWith('https://'))
      throw new ConflictError('The key of SuperAI, the secret of the webhook and a public https address are needed.', {
        reason: 'WEBHOOK_NOT_CONFIGURED',
      });
    if ((await this.carriers.findWebhookUrl()) !== webhookUrl) await this.carriers.registerWebhook(webhookUrl);
  }
}
