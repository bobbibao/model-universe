import { Body, Controller, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { type ConsentDto, consentSchema } from '../dto/consent.dto.js';
import { ConsentService } from '../services/consent.service.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';

@ApiTags('consent')
@Controller({ path: 'consent', version: '1' })
export class ConsentController {
  constructor(private readonly consent: ConsentService) {}

  @Post()
  @LimitRequests({ name: 'consent', max: 60 })
  @Public()
  @ApiOperation({ summary: 'Record the choice of a visitor in the cookie banner, without who it was' })
  @ApiCreatedResponse()
  record(@Body({ schema: consentSchema }) choice: ConsentDto): Promise<void> {
    return this.consent.record(choice);
  }
}
