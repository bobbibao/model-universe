import { ConfigService } from '@nestjs/config';
import { QueryBus } from '@nestjs/cqrs';
import { Tool } from '@nestjs/mcp';
import type { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';
import { ListProposalsQuery } from '../application/queries/list-proposals/list-proposals.query.js';
import { type ListProposalsToolDto, listProposalsToolSchema, proposalsAnswerSchema } from './change.schema.js';
import { ConnectedTools, readTool } from '../../api-bridge/index.js';
import { PROPOSALS_PAGE } from './write-tool.js';

const PER_PAGE = 20;

@ConnectedTools()
export class ProposalTools {
  private readonly adminUrl: string;

  constructor(
    private readonly queryBus: QueryBus,
    config: ConfigService<Env, true>,
  ) {
    this.adminUrl = config.get('ADMIN_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'list_proposals',
    title: 'List the proposals',
    description: `Prices and stock corrections that applications proposed, the newest first, ${PER_PAGE} to a page.`,
    inputSchema: listProposalsToolSchema,
    outputSchema: proposalsAnswerSchema,
    ...readTool('products:read'),
  })
  async listProposals({ state, page }: ListProposalsToolDto): Promise<z.input<typeof proposalsAnswerSchema>> {
    const asked = new ListProposalsQuery(state ? [state] : [], { page, perPage: PER_PAGE });
    const { items, ...found } = await this.queryBus.execute(asked);
    return {
      ...{ page: found.page, perPage: found.perPage, total: found.total },
      approvalUrl: `${this.adminUrl}${PROPOSALS_PAGE}`,
      // Who decided is a colleague, whose name stays in the shop.
      proposals: items.map(({ change, createdAt, ...proposal }) => ({
        ...{ id: proposal.id, changeId: proposal.changeId, productId: proposal.productId, sku: proposal.sku },
        ...{ productName: proposal.productName, why: proposal.why, state: proposal.state },
        ...{ isOutdated: proposal.isOutdated, application: proposal.application },
        ...{ kind: change.kind, before: { ...change.before }, after: { ...change.after } },
        createdAt: createdAt.toISOString(),
      })),
    };
  }
}
