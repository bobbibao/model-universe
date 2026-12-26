import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type CostTypeDto,
  costTypeResponseSchema,
  costTypesResponseSchema,
  type CreateCostTypeDto,
  createCostTypeSchema,
  type RemoveCostTypeDto,
  removeCostTypeSchema,
  removedCostTypeResponseSchema,
  type UpdateCostTypeDto,
  updateCostTypeSchema,
} from '../dto/cost-type.dto.js';
import { CostTypesService } from '../services/cost-types.service.js';

@ApiTags('finance')
@RequirePermission('finance:manage')
@Controller({ path: 'admin/finance/cost-types', version: '1' })
export class AdminCostTypesController {
  constructor(private readonly costTypes: CostTypesService) {}

  @Get()
  @ApiOperation({ summary: 'What the shop spends money on and the usual price of each, those in use first' })
  @ApiOkResponse({ standardSchema: costTypesResponseSchema })
  list(): Promise<CostTypeDto[]> {
    return this.costTypes.list();
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add a cost type' })
  @ApiCreatedResponse({ standardSchema: costTypeResponseSchema })
  create(
    @Body({ schema: createCostTypeSchema }) costType: CreateCostTypeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<CostTypeDto> {
    return this.costTypes.create(costType, userId);
  }

  @Put(':costTypeId')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Change a cost type; recorded expenses keep the price and unit they were written with' })
  @ApiOkResponse({ standardSchema: costTypeResponseSchema })
  update(
    @Param('costTypeId', { schema: idSchema }) id: number,
    @Body({ schema: updateCostTypeSchema }) costType: UpdateCostTypeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<CostTypeDto> {
    return this.costTypes.update(id, costType, userId);
  }

  @Post(':costTypeId/remove')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Take a cost type off the list; its expenses stay' })
  @ApiOkResponse({ standardSchema: removedCostTypeResponseSchema })
  async remove(
    @Param('costTypeId', { schema: idSchema }) id: number,
    @Body({ schema: removeCostTypeSchema }) { expectedVersion }: RemoveCostTypeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<{ removed: true }> {
    await this.costTypes.remove(id, expectedVersion, userId);
    return { removed: true };
  }
}
