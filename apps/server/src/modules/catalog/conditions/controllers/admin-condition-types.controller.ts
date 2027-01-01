import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import {
  adminConditionTypesResponseSchema,
  conditionTypeKeySchema,
  conditionTypeResponseSchema,
  type CreateConditionTypeDto,
  createConditionTypeSchema,
  type ListedConditionTypeDto,
  type UpdateConditionTypeDto,
  updateConditionTypeSchema,
} from '../dto/condition-type.dto.js';
import type { IConditionType } from '../policies/condition-type.js';
import { ConditionTypesService } from '../services/condition-types.service.js';

@ApiTags('conditions')
@Controller({ path: 'admin/condition-types', version: '1' })
export class AdminConditionTypesController {
  constructor(private readonly types: ConditionTypesService) {}

  @Get()
  @RequirePermission('products:read')
  @ApiOperation({ summary: 'The conditions a unit can be sold in, with the number of products in each' })
  @ApiOkResponse({ standardSchema: adminConditionTypesResponseSchema })
  list(): Promise<ListedConditionTypeDto[]> {
    return this.types.listForAdmin();
  }

  @Post()
  @RequirePermission('products:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a condition with its rules' })
  @ApiCreatedResponse({ standardSchema: conditionTypeResponseSchema })
  create(
    @Body({ schema: createConditionTypeSchema }) type: CreateConditionTypeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IConditionType> {
    return this.types.create(type, userId);
  }

  @Patch(':key')
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Rename, describe, order or retire a condition; the rules only of an added one' })
  @ApiOkResponse({ standardSchema: conditionTypeResponseSchema })
  update(
    @Param('key', { schema: conditionTypeKeySchema }) key: string,
    @Body({ schema: updateConditionTypeSchema }) values: UpdateConditionTypeDto,
  ): Promise<IConditionType> {
    return this.types.update(key, values);
  }

  @Delete(':key')
  @HttpCode(204)
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Delete an added condition no product has' })
  @ApiNoContentResponse()
  remove(@Param('key', { schema: conditionTypeKeySchema }) key: string): Promise<void> {
    return this.types.remove(key);
  }
}
