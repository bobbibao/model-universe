import { Injectable, Logger } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { addDays, businessDay } from '#common/domain/business-day.js';
import { McpToolDayModel } from '../models/mcp-tool-day.model.js';

/** `error`: the shop failed; a product that does not exist is an answer. `blocked`: refused before the tool ran. */
export type CallOutcome = 'answered' | 'error' | 'blocked';

export interface IToolUsage {
  readonly tool: string;
  readonly calls: number;
  readonly errors: number;
  readonly blocked: number;
}

const COUNT = `
  INSERT INTO mcp.mcp_tool_day AS known (day, tool, calls, errors, blocked)
  VALUES (:day, :tool, :calls, :errors, :blocked)
  ON CONFLICT (day, tool) DO UPDATE SET calls = known.calls + excluded.calls,
    errors = known.errors + excluded.errors, blocked = known.blocked + excluded.blocked`;

@Injectable()
export class McpUsageService {
  private readonly logger = new Logger(McpUsageService.name);

  constructor(private readonly sequelize: Sequelize) {}

  /** Never fails the call it counts. */
  async count(tool: string, outcome: CallOutcome): Promise<void> {
    const replacements = {
      ...{ day: businessDay(new Date()), tool, calls: outcome === 'blocked' ? 0 : 1 },
      ...{ errors: outcome === 'error' ? 1 : 0, blocked: outcome === 'blocked' ? 1 : 0 },
    };
    try {
      await this.sequelize.query(COUNT, { replacements });
    } catch (error) {
      this.logger.warn(`A call of ${tool} was not counted: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }

  /** The last `days` days of the shop, today included, one row for each tool and day. */
  async list(days: number): Promise<readonly (IToolUsage & { readonly day: string })[]> {
    const rows = await McpToolDayModel.findAll({
      where: { day: { [Op.gte]: addDays(businessDay(new Date()), 1 - days) } },
      order: [
        ['day', 'ASC'],
        ['tool', 'ASC'],
      ],
    });
    return rows.map(({ day, tool, calls, errors, blocked }) => ({ day, tool, calls, errors, blocked }));
  }
}
