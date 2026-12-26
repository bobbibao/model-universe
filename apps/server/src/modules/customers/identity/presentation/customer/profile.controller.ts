import { Body, Controller, HttpCode, Post, Put } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { SaveCheckoutContactCommand } from '../../application/accounts/commands/save-checkout-contact/save-checkout-contact.command.js';
import { UpdateProfileCommand } from '../../application/accounts/commands/update-profile/update-profile.command.js';
import type { IAccountProps } from '../../domain/accounts/account.entity.js';
import {
  accountResponseSchema,
  type CheckoutContactDto,
  checkoutContactSchema,
  savedContactResponseSchema,
  type UpdateProfileDto,
  updateProfileSchema,
} from '../dto/profile.dto.js';

@ApiTags('identity')
@SignedIn()
@Controller({ path: 'users/me', version: '1' })
export class ProfileController {
  constructor(private readonly commandBus: CommandBus) {}

  @Put()
  @ApiOperation({ summary: 'Change the name, phone or address of the signed-in person; only the given fields change' })
  @ApiOkResponse({ standardSchema: accountResponseSchema })
  async update(
    @CurrentActor() { userId }: IActor,
    @Body({ schema: updateProfileSchema }) change: UpdateProfileDto,
  ): Promise<{ readonly user: IAccountProps }> {
    const account = await this.commandBus.execute(new UpdateProfileCommand(userId, change));
    return { user: account.props };
  }

  @Post('checkout-contact')
  @HttpCode(200)
  @ApiOperation({ summary: 'Fill the empty phone and address of a customer with what they type at checkout' })
  @ApiOkResponse({ standardSchema: savedContactResponseSchema })
  async saveCheckoutContact(
    @CurrentActor() { userId }: IActor,
    @Body({ schema: checkoutContactSchema }) contact: CheckoutContactDto,
  ): Promise<{ readonly saved: readonly string[] }> {
    return { saved: await this.commandBus.execute(new SaveCheckoutContactCommand(userId, contact)) };
  }
}
