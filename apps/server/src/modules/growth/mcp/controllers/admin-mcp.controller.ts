import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { McpRegistry } from '@nestjs/mcp';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { addDays, businessDay } from '#common/domain/business-day.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import { type IMcpSettings, McpSettingsService } from '../services/mcp-settings.service.js';
import { McpUsageService } from '../services/mcp-usage.service.js';
import {
  type ChangeMcpDto,
  changeMcpSchema,
  type McpDto,
  mcpResponseSchema,
  mcpUsageQuerySchema,
  messageLimits,
} from '../dto/mcp.dto.js';

const DEFAULT_DAYS = 30;

interface ICounts {
  readonly calls: number;
  readonly errors: number;
  readonly blocked: number;
}
const sumOf = (rows: readonly ICounts[]): ICounts => ({
  calls: rows.reduce((sum, { calls }) => sum + calls, 0),
  errors: rows.reduce((sum, { errors }) => sum + errors, 0),
  blocked: rows.reduce((sum, { blocked }) => sum + blocked, 0),
});

@ApiTags('mcp')
@RequirePermission('agent:manage')
@Controller({ path: 'admin/mcp', version: '1' })
export class AdminMcpController {
  private readonly address: string;

  constructor(
    private readonly settings: McpSettingsService,
    private readonly usage: McpUsageService,
    private readonly registry: McpRegistry,
    config: ConfigService<Env, true>,
  ) {
    this.address = new URL('/api/mcp', config.get('SHOP_PUBLIC_URL', { infer: true })).href;
  }

  @Get()
  @RequirePermission('agent:read')
  @ApiOperation({ summary: 'What the assistants of other companies may ask the shop, and what they asked' })
  @ApiOkResponse({ standardSchema: mcpResponseSchema })
  async get(@Query({ schema: mcpUsageQuerySchema }) { days }: { readonly days: number }): Promise<McpDto> {
    return this.answer(await this.settings.read(), days);
  }

  @Put()
  @ApiOperation({ summary: 'Close the endpoint or one of its tools, or lower the limit; every change is audited' })
  @ApiOkResponse({ standardSchema: mcpResponseSchema })
  async change(
    @Body({ schema: changeMcpSchema }) { expectedVersion, closedTools, ...wanted }: ChangeMcpDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<McpDto> {
    const known = this.registry.tools.map(({ name }) => name);
    if (closedTools.some((tool) => !known.includes(tool)))
      throw new InvalidRequestError('There is no such tool.', { reason: 'UNKNOWN_TOOL' });
    const wish = { ...wanted, closedTools: [...new Set(closedTools)].toSorted(), version: expectedVersion };
    return this.answer(await this.settings.change(wish, userId), DEFAULT_DAYS);
  }

  private async answer({ closedTools, ...settings }: IMcpSettings, days: number): Promise<McpDto> {
    const rows = await this.usage.list(days);
    const first = addDays(businessDay(new Date()), 1 - days);
    return {
      ...settings,
      ...messageLimits,
      address: this.address,
      tools: this.registry.tools.map(({ name, options: { title = name, description = '' } }) => ({
        ...{ name, title, description, isOn: !closedTools.includes(name) },
        ...sumOf(rows.filter(({ tool }) => tool === name)),
      })),
      days: Array.from({ length: days }, (_, index) => addDays(first, index)).map((day) => ({
        day,
        ...sumOf(rows.filter((row) => row.day === day)),
      })),
    };
  }
}
