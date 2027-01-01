import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { type ConditionNodeDto, conditionTreeResponseSchema } from '../dto/condition-node.dto.js';
import { ConditionTreeService } from '../services/condition-tree.service.js';
import { conditionTypesResponseSchema } from '../dto/condition-type.dto.js';
import type { IConditionType } from '../policies/condition-type.js';
import { ConditionTypesService } from '../services/condition-types.service.js';
import {
  type ModelFamilyDto,
  modelFamiliesResponseSchema,
  type SearchModelFamiliesDto,
  searchModelFamiliesSchema,
} from '../dto/model-family.dto.js';
import { ModelFamiliesService } from '../services/model-families.service.js';

@ApiTags('conditions')
@Controller({ version: '1' })
@Public()
export class ConditionsController {
  constructor(
    private readonly types: ConditionTypesService,
    private readonly tree: ConditionTreeService,
    private readonly families: ModelFamiliesService,
  ) {}

  @Get('condition-types')
  @ApiOperation({ summary: 'The conditions a unit can be sold in, retired ones included' })
  @ApiOkResponse({ standardSchema: conditionTypesResponseSchema })
  listTypes(): Promise<IConditionType[]> {
    return this.types.list();
  }

  @Get('condition-nodes')
  @ApiOperation({ summary: 'The tree of detailed conditions, retired ones included' })
  @ApiOkResponse({ standardSchema: conditionTreeResponseSchema })
  async listNodes(): Promise<ConditionNodeDto[]> {
    return [...(await this.tree.nodes()).values()];
  }

  @Get('model-families')
  @ApiOperation({ summary: 'The first 50 models of the shop whose name or code contains the text' })
  @ApiOkResponse({ standardSchema: modelFamiliesResponseSchema })
  searchFamilies(
    @Query({ schema: searchModelFamiliesSchema }) { q }: SearchModelFamiliesDto,
  ): Promise<ModelFamilyDto[]> {
    return this.families.search(q);
  }
}
