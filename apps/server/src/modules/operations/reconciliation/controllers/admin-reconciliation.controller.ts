import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { DifferenceFinder, type IDifference } from '../services/difference.finder.js';
import { differencesResponseSchema } from '../dto/reconciliation.dto.js';

@ApiTags('finance')
@RequirePermission('finance:manage')
@Controller({ path: 'admin/finance/differences', version: '1' })
export class AdminReconciliationController {
  constructor(private readonly finder: DifferenceFinder) {}

  @Get()
  @ApiOperation({ summary: 'Where orders, payments and stock do not match right now; at most 100 of each kind' })
  @ApiOkResponse({ standardSchema: differencesResponseSchema })
  list(): Promise<IDifference[]> {
    return this.finder.find();
  }
}
