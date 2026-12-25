import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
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
import { idSchema } from '#platform/http/request.schema.js';
import {
  adminConditionTreeResponseSchema,
  type ConditionNodeDto,
  conditionNodeResponseSchema,
  type CreateConditionNodeDto,
  createConditionNodeSchema,
  type ListedConditionNodeDto,
  type RemoveConditionNodeDto,
  removeConditionNodeSchema,
  type UpdateConditionNodeDto,
  updateConditionNodeSchema,
} from '../dto/condition-node.dto.js';
import { ConditionTreeService } from '../services/condition-tree.service.js';

@ApiTags('conditions')
@Controller({ path: 'admin/condition-nodes', version: '1' })
export class AdminConditionTreeController {
  constructor(private readonly tree: ConditionTreeService) {}

  @Get()
  @RequirePermission('products:read')
  @ApiOperation({ summary: 'The tree of detailed conditions, with the number of products below each' })
  @ApiOkResponse({ standardSchema: adminConditionTreeResponseSchema })
  list(): Promise<ListedConditionNodeDto[]> {
    return this.tree.listForAdmin();
  }

  @Post()
  @RequirePermission('products:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a condition or a group' })
  @ApiCreatedResponse({ standardSchema: conditionNodeResponseSchema })
  create(
    @Body({ schema: createConditionNodeSchema }) node: CreateConditionNodeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ConditionNodeDto> {
    return this.tree.create(node, userId);
  }

  @Patch(':nodeId')
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Change, move or retire a condition; what products have stays valid' })
  @ApiOkResponse({ standardSchema: conditionNodeResponseSchema })
  update(
    @Param('nodeId', { schema: idSchema }) id: number,
    @Body({ schema: updateConditionNodeSchema }) values: UpdateConditionNodeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ConditionNodeDto> {
    return this.tree.update(id, values, userId);
  }

  @Delete(':nodeId')
  @HttpCode(204)
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Delete a condition that was never used' })
  @ApiNoContentResponse()
  remove(
    @Param('nodeId', { schema: idSchema }) id: number,
    @Query({ schema: removeConditionNodeSchema }) { expectedVersion }: RemoveConditionNodeDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.tree.remove(id, expectedVersion, userId);
  }
}
