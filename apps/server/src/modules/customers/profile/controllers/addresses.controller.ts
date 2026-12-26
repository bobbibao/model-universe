import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type AddAddressDto,
  addAddressSchema,
  type AddressDto,
  addressesResponseSchema,
  addressResponseSchema,
  type ChangeAddressDto,
  changeAddressSchema,
  type RemoveAddressDto,
  removeAddressSchema,
  removedAddressResponseSchema,
} from '../dto/address.dto.js';
import { AddressesService } from '../services/addresses.service.js';

/** The address book of the signed-in customer; an address of somebody else is a 404. */
@ApiTags('addresses')
@SignedIn()
@Controller({ path: 'addresses', version: '1' })
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'The saved addresses, the last used first' })
  @ApiOkResponse({ standardSchema: addressesResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<AddressDto[]> {
    return this.addresses.list(userId);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Save an address; one that is in the book already is updated' })
  @ApiOkResponse({ standardSchema: addressResponseSchema })
  add(
    @Body({ schema: addAddressSchema }) address: AddAddressDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<AddressDto> {
    return this.addresses.add(userId, address);
  }

  @Put(':addressId')
  @ApiOperation({ summary: 'Change an address' })
  @ApiOkResponse({ standardSchema: addressResponseSchema })
  change(
    @Param('addressId', { schema: idSchema }) id: number,
    @Body({ schema: changeAddressSchema }) address: ChangeAddressDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<AddressDto> {
    return this.addresses.change(userId, id, address);
  }

  @Post(':addressId/remove')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove an address from the book; orders keep theirs' })
  @ApiOkResponse({ standardSchema: removedAddressResponseSchema })
  async remove(
    @Param('addressId', { schema: idSchema }) id: number,
    @Body({ schema: removeAddressSchema }) { expectedVersion }: RemoveAddressDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<{ removed: true }> {
    await this.addresses.remove(userId, id, expectedVersion);
    return { removed: true };
  }
}
