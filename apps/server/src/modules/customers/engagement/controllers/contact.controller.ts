import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { type SendContactDto, sendContactSchema } from '../dto/contact.dto.js';
import { ContactsService } from '../services/contacts.service.js';

@ApiTags('contact')
@Controller({ path: 'contact', version: '1' })
export class ContactController {
  constructor(private readonly contacts: ContactsService) {}

  @Post()
  @Public()
  @HttpCode(204)
  @LimitRequests({ name: 'contact', max: 10 })
  @ApiOperation({ summary: 'Write to the shop' })
  @ApiNoContentResponse()
  send(@Body({ schema: sendContactSchema }) contact: SendContactDto): Promise<void> {
    return this.contacts.receive(contact);
  }
}
