import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { PoliciesService } from '../services/policies.service.js';
import {
  type ApprovePolicyDto,
  approvePolicySchema,
  type ListPoliciesDto,
  listPoliciesSchema,
  type PolicyDto,
  policyNameSchema,
  policyPageResponseSchema,
  policyResponseSchema,
} from '../dto/policy.dto.js';
import type { PolicyName } from '../policies/policy-settings.policy.js';

@ApiTags('policies')
@RequirePermission('policies:manage')
@Controller({ path: 'admin/policies', version: '1' })
export class AdminPoliciesController {
  constructor(private readonly policies: PoliciesService) {}

  @Get()
  @ApiOperation({ summary: 'Approved policies and scopes of admins by name, the latest version first' })
  @ApiOkResponse({ standardSchema: policyPageResponseSchema })
  list(@Query({ schema: listPoliciesSchema }) { name, ...page }: ListPoliciesDto): Promise<IPage<PolicyDto>> {
    return this.policies.list(name, page);
  }

  @Post(':name/approval')
  @ApiOperation({ summary: 'Approve new settings of a policy, as its next version' })
  @ApiCreatedResponse({ standardSchema: policyResponseSchema })
  approve(
    @Param('name', { schema: policyNameSchema }) name: PolicyName,
    @Body({ schema: approvePolicySchema }) approval: ApprovePolicyDto,
    @CurrentActor() actor: IActor,
  ): Promise<PolicyDto> {
    return this.policies.approve(name, approval, actor);
  }
}
