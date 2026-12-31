import type { CallToolResult } from '@modelcontextprotocol/server';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IConnectedApplication } from '../../connections/index.js';
import { connectedApplication } from '../http/connected-application.js';
import { changeRuleOf } from '../policies/change-rules.policy.js';
import { type IOperation, OperationCatalogue } from '../services/operation.catalogue.js';
import { missingScopes, OperationRunner } from '../services/operation.runner.js';
import { asText, toolAnswer } from './bridge-answer.js';
import { ConnectedTools, readTool } from './connected-tools.decorator.js';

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
  const { id, summary, area, parameters, body, files, maxFiles, formFields } = operation;
  const missing = missingScopes(operation, scopes);
  return {
    ...{ operation: id, summary, area, runWith: toolOf(operation) },
    ...(missing.length > 0 && { isAllowed: false, missing }),
    inputs: Object.fromEntries(
      parameters.map(({ name, isRequired, schema }) => [name, { ...schema, ...(isRequired && { isRequired }) }]),
    ),
    ...(body && { moreInputs: body }),
    ...(files !== null && {
      moreInputs: { links: `a list of https addresses: at most ${maxFiles}, up to 5 MB each`, ...formFields },
    }),
  };
};

/** Everything the site shows and does for the person of a connection, without a tool for each of its pages. */
@ConnectedTools()
export class BridgeTools {
  constructor(
    private readonly catalogue: OperationCatalogue,
    private readonly runner: OperationRunner,
  ) {}

  @Tool({
    name: 'find_operation',
    title: 'Find what the shop can show or do',
    description:
      'Looks through everything the site of Model Universe can show or do for the person of this connection: for an ' +
      'admin the whole admin site, such as orders, shipping, refunds, finance and marketing; for a customer what is ' +
      'theirs, such as orders, reservations, points, vouchers, reviews, addresses, trade-in and pawn. Answers the ' +
      `best ${MAX_FOUND} with their inputs and the tool that runs each.`,
    inputSchema: findOperationSchema,
    ...readTool(),
  })
  findOperation({ words }: z.output<typeof findOperationSchema>, { authInfo }: McpContext): CallToolResult {
    const application = connectedApplication(authInfo);
    const found = this.catalogue.search(words, MAX_FOUND, application.audience);
    return asText({ found: found.map((operation) => describe(operation, application)) });
  }

  @Tool({
    name: 'read_shop',
    title: 'Read from the shop',
    description:
      'Runs one reading operation of the Model Universe API that find_operation named, with the rights of the person ' +
      'of this connection. It changes nothing.',
    inputSchema: readShopSchema,
    ...readTool(),
  })
  async readShop(
    { operation: id, input }: z.output<typeof readShopSchema>,
    { authInfo, signal }: McpContext,
  ): Promise<CallToolResult> {
    const application = connectedApplication(authInfo);
    const operation = this.catalogue.get(id, application.audience);
    if (operation.method !== 'get')
      throw new InvalidRequestError(`${id} changes something, and read_shop only reads. Use ${toolOf(operation)}.`);
    const answered = await this.runner.run(operation, input, application, { signal });
    return toolAnswer(answered);
  }
}
