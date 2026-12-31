import {
  type CallToolResult,
  type ClientCapabilities,
  CLIENT_CAPABILITIES_META_KEY,
  inputRequired,
  type InputRequiredResult,
} from '@modelcontextprotocol/server';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { McpContext } from '@nestjs/mcp';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';
import type { Audience } from '../../connections/index.js';
import { connectedApplication } from '../http/connected-application.js';
import { areaToolOf } from '../policies/area.policy.js';
import { changeRuleOf } from '../policies/change-rules.policy.js';
import { ApplicationChangesService } from '../services/application-changes.service.js';
import { type IOperation, OperationCatalogue } from '../services/operation.catalogue.js';
import { OperationRunner } from '../services/operation.runner.js';
import { asText, outcomeAnswer, toolAnswer } from './bridge-answer.js';

/** Where a person enters the code of their authenticator app for one change. */
const CONFIRM_PAGE = '/admin/ai/connections/confirm';

/** What the tools that run an operation take. */
export const operationSchema = z.object({
  operation: z.string().max(100).describe('The id from find_operation, such as "AdminOrder.list".'),
  input: z
    .record(z.string(), z.unknown())
    .default({})
    .describe('All inputs find_operation names, in one object: { "orderId": 12 }.'),
});
export const changeSchema = operationSchema.extend({
  idempotencyKey: z.uuid().describe('A new UUID for each change. Send the same one again only to repeat a lost call.'),
});
export const confirmSchema = z.object({ changeId: z.uuid().describe('From prepare_change.') });

/** The tool that runs an operation, or begins with it. */
export const toolOf = ({ id, method, area }: IOperation, audience: Audience): string => {
  if (method === 'get') return areaToolOf(audience, area, 'read');
  return changeRuleOf(id) ? 'prepare_change' : areaToolOf(audience, area, 'change');
};

/** People allow and block tools by what these say of themselves, so none does the work of another. */
const assertTool = ({ name }: McpContext, id: string, right: string): void => {
  if (name !== right) throw new InvalidRequestError(`${id} does not go through ${name}. Use ${right}.`);
};

/** Applications that can open a page for a person themselves; the others give the link in words. */
const opensPages = ({ server }: McpContext): boolean => {
  const envelope = server.mcpReq.envelope as
    { readonly [CLIENT_CAPABILITIES_META_KEY]?: ClientCapabilities } | undefined;
  return envelope?.[CLIENT_CAPABILITIES_META_KEY]?.elicitation?.url !== undefined;
};

/** What the tools of an area do, and those of customers for the whole shop. */
@Injectable()
export class BridgeRuns {
  private readonly shopUrl: string;

  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
    private readonly changes: ApplicationChangesService,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  async read(
    { operation: id, input }: z.output<typeof operationSchema>,
    context: McpContext,
  ): Promise<CallToolResult> {
    const application = connectedApplication(context.authInfo);
    const operation = this.catalogue.get(id, application.audience);
    assertTool(context, id, toolOf(operation, application.audience));
    return toolAnswer(await this.runner.run(operation, input, application, { signal: context.signal }));
  }

  async change(
    { operation: id, input, idempotencyKey }: z.output<typeof changeSchema>,
    context: McpContext,
  ): Promise<CallToolResult> {
    const application = connectedApplication(context.authInfo);
    assertTool(context, id, toolOf(this.catalogue.get(id, application.audience), application.audience));
    return outcomeAnswer(await this.changes.doAtOnce(id, input, idempotencyKey, application));
  }

  async confirm(
    { changeId }: z.output<typeof confirmSchema>,
    context: McpContext,
  ): Promise<CallToolResult | InputRequiredResult> {
    const application = connectedApplication(context.authInfo);
    const { id, area } = await this.changes.operationOf(changeId, application);
    assertTool(context, id, areaToolOf(application.audience, area, 'confirm'));
    const outcome = await this.changes.confirm(changeId, application);
    if (outcome) return outcomeAnswer(outcome);
    const link = `${this.shopUrl}${CONFIRM_PAGE}/${changeId}`;
    // Somebody who was at the page and did not confirm is not sent there again and again.
    if (opensPages(context) && !context.server.mcpReq.inputResponses)
      return inputRequired({
        inputRequests: {
          code: inputRequired.elicitUrl({
            message: 'Shop cần bạn xác nhận việc này bằng mã 6 số trong ứng dụng xác thực.',
            url: link,
          }),
        },
      });
    return asText({
      isDone: false,
      link,
      whatNow:
        'The person has not confirmed it yet. Give them this link: they look at the change there and enter the code ' +
        `of their authenticator app. Then call ${context.name} again.`,
    });
  }
}
