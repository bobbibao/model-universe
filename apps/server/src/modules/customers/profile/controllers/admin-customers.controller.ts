import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { customerPageResponseSchema } from '../dto/customer-page.dto.js';
import { CustomerPageService } from '../services/customer-page.service.js';

@ApiTags('profile')
@Controller({ path: 'admin/users/:userId/profile', version: '1' })
@RequirePermission('accounts:read')
export class AdminCustomersController {
  constructor(private readonly page: CustomerPageService) {}

  @Get()
  @ApiOperation({ summary: 'One customer: contacts, orders, points, codes, holds, returns and messages' })
  @ApiOkResponse({ standardSchema: customerPageResponseSchema })
  read(@Param('userId', { schema: idSchema }) userId: number): ReturnType<CustomerPageService['read']> {
    return this.page.read(userId);
  }
}
