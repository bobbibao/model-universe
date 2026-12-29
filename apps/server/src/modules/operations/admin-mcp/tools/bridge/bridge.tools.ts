import type { CallToolResult } from '@modelcontextprotocol/server';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import {
  changeRuleOf,
  type IOperation,
  missingScopes,
  OperationCatalogue,
  OperationRunner,
} from '../../../api-bridge/index.js';
import type { IConnectedApplication } from '../../../connections/index.js';
import { connectedApplication } from '../../http/connected-application.js';
import { AdminTools, readTool } from '../admin-tools.decorator.js';
import { asText, shopAnswer } from './bridge-answer.js';

const MAX_FOUND = 8;

const findOperationSchema = z.object({
  words: z
    .string()
    .trim()
    .min(2)
    .max(200)
    .describe('A few English words for what you look for, such as "refunds waiting" or "cancel an order".'),
});
const readShopSchema = z.object({
  operation: z.string().max(100).describe('The id from find_operation, such as "AdminOrder.list".'),
  input: z
    .record(z.string(), z.unknown())
    .default({})
    .describe('The inputs find_operation names, by name: { "orderId": 12 }.'),
});

const toolOf = ({ id, method }: IOperation): string => {
  if (method === 'get') return 'read_shop';
  return changeRuleOf(id) ? 'prepare_change' : 'change_shop';
};

const describe = (operation: IOperation, { scopes }: IConnectedApplication) => {
  const { id, summary, area, parameters, body, files } = operation;
  const missing = missingScopes(operation, scopes);
  return {
    ...{ operation: id, summary, area, runWith: toolOf(operation) },
    ...(missing.length > 0 && { isAllowed: false, missing }),
    inputs: Object.fromEntries(
      parameters.map(({ name, isRequired, schema }) => [name, { ...schema, ...(isRequired && { isRequired }) }]),
    ),
    ...(body && { moreInputs: body }),
    ...(files !== null && { moreInputs: { links: 'https addresses of up to 10 pictures' } }),
  };
};

/** Everything the admin site shows and does, without a tool for each of its pages. */
@AdminTools()
export class BridgeTools {
  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
  ) {}

  @Tool({
    name: 'find_operation',
    title: 'Find what the shop can show or do',
    description:
      'Looks through everything the admin site of Model Universe can show or do: orders, shipping, returns, refunds, buyback, ' +
      'pawn, partners, coupons, sales, marketing, finance, reports, customers, policies and the AI area. Answers the ' +
      `best ${MAX_FOUND} with their inputs and the tool that runs each.`,
    inputSchema: findOperationSchema,
    ...readTool(),
  })
  findOperation({ words }: z.output<typeof findOperationSchema>, { authInfo }: McpContext): CallToolResult {
    const application = connectedApplication(authInfo);
    const found = this.catalogue.search(words, MAX_FOUND);
    return asText({ found: found.map((operation) => describe(operation, application)) });
  }

  @Tool({
    name: 'read_shop',
    title: 'Read from the shop',
    description:
      'Runs one reading operation of the Model Universe API that find_operation named, with the rights of the admin of ' +
      'this connection. It changes nothing.',
    inputSchema: readShopSchema,
    ...readTool(),
  })
  async readShop(
    { operation: id, input }: z.output<typeof readShopSchema>,
    { authInfo, signal }: McpContext,
  ): Promise<CallToolResult> {
    const operation = this.catalogue.get(id);
    if (operation.method !== 'get')
      throw new InvalidRequestError(`${id} changes something, and read_shop only reads. Use ${toolOf(operation)}.`);
    const answered = await this.runner.run(operation, input, connectedApplication(authInfo), { signal });
    if ('refusal' in answered) return asText(answered.refusal, true);
    if ('link' in answered)
      return asText({
        link: answered.link,
        note: 'Give the person this link. It works for a short time, or after the sign-in at the shop.',
      });
    return shopAnswer(answered.answer, answered);
  }
}
