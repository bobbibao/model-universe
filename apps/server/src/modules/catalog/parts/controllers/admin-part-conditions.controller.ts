import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type PartConditionDto,
  partConditionResponseSchema,
  partConditionsResponseSchema,
  type SavePartConditionDto,
  savePartConditionSchema,
} from '../dto/part-condition.dto.js';
import { PartConditionsService } from '../services/part-conditions.service.js';

@ApiTags('parts')
@Controller({ path: 'admin/part-conditions', version: '1' })
export class AdminPartConditionsController {
  constructor(private readonly conditions: PartConditionsService) {}

  @Get()
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'The conditions parts are sold in, hidden ones included' })
  @ApiOkResponse({ standardSchema: partConditionsResponseSchema })
  list(): Promise<PartConditionDto[]> {
    return this.conditions.list();
  }

  @Post()
  @RequirePermission('parts:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a condition of parts' })
  @ApiCreatedResponse({ standardSchema: partConditionResponseSchema })
  create(@Body({ schema: savePartConditionSchema }) condition: SavePartConditionDto): Promise<PartConditionDto> {
    return this.conditions.create(condition);
  }

  @Put(':conditionId')
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Change, hide or show a condition of parts; orders keep what they were sold in' })
  @ApiOkResponse({ standardSchema: partConditionResponseSchema })
  update(
    @Param('conditionId', { schema: idSchema }) id: number,
    @Body({ schema: savePartConditionSchema }) condition: SavePartConditionDto,
  ): Promise<PartConditionDto> {
    return this.conditions.update(id, condition);
  }
}
