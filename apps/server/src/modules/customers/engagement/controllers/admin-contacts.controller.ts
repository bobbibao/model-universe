import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type ContactDto,
  contactPageResponseSchema,
  contactResponseSchema,
  type ListContactsDto,
  listContactsSchema,
  type SetContactStatusDto,
  setContactStatusSchema,
} from '../dto/contact.dto.js';
import { ContactsService } from '../services/contacts.service.js';

@ApiTags('contact')
@Controller({ path: 'admin/contacts', version: '1' })
export class AdminContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  @RequirePermission('contacts:read')
  @ApiOperation({ summary: 'Contact messages: what people wrote to the shop, the latest first' })
  @ApiOkResponse({ standardSchema: contactPageResponseSchema })
  list(@Query({ schema: listContactsSchema }) filter: ListContactsDto): Promise<IPage<ContactDto>> {
    return this.contacts.list(filter);
  }

  @Put(':messageId/status')
  @RequirePermission('contacts:handle')
  @ApiOperation({ summary: 'Mark a message as handled, or as new again' })
  @ApiOkResponse({ standardSchema: contactResponseSchema })
  setStatus(
    @Param('messageId', { schema: idSchema }) messageId: number,
    @Body({ schema: setContactStatusSchema }) status: SetContactStatusDto,
  ): Promise<ContactDto> {
    return this.contacts.setStatus(messageId, status);
  }
}
