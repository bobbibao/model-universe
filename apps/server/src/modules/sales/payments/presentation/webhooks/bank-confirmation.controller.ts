import { Body, Controller, Headers, HttpCode, Inject, Post, VERSION_NEUTRAL } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { ConfirmRefundCommand } from '../../application/commands/confirm-refund/confirm-refund.command.js';
import {
  BANK_CONFIRMATION_VERIFIER,
  type IBankConfirmationVerifier,
} from '../../application/ports/bank-confirmation.verifier.interface.js';
import { type BankConfirmationResponseDto, bankConfirmationResponseSchema } from '../dto/bank-confirmation.dto.js';

@ApiTags('payments')
@Controller({ path: 'payments/bank/confirmation', version: VERSION_NEUTRAL })
export class BankConfirmationController {
  constructor(
    @Inject(BANK_CONFIRMATION_VERIFIER) private readonly verifier: IBankConfirmationVerifier,
    private readonly commandBus: CommandBus,
  ) {}

  /** The signature is the proof; the body stays untrusted until the verifier checked it. */
  @Post()
  @HttpCode(200)
  @Public()
  @ApiHeader({ name: 'x-bank-signature', required: true, description: 'HMAC SHA-256 of the confirmation, in hex' })
  @ApiOperation({ summary: 'The bank adapter reports that a refund was paid out' })
  @ApiOkResponse({ standardSchema: bankConfirmationResponseSchema })
  async receive(
    @Body() body: unknown,
    @Headers('x-bank-signature') signature: string | undefined,
  ): Promise<BankConfirmationResponseDto> {
    const { refundId, ...payout } = this.verifier.verify(body, signature);
    const isNew = await this.commandBus.execute(new ConfirmRefundCommand(refundId, payout, 'bank_signature'));
    return isNew ? { recorded: true } : { recorded: true, replay: true };
  }
}
