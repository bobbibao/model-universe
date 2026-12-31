import type { CallToolResult } from '@modelcontextprotocol/server';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import type { IConnectedApplication } from '../../connections/index.js';
import { connectedApplication } from '../http/connected-application.js';
import { type IOperation, OperationCatalogue } from '../services/operation.catalogue.js';
import { missingScopes } from '../services/operation.runner.js';
import { asText } from './bridge-answer.js';
import { toolOf } from './bridge.runs.js';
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

const describe = (operation: IOperation, { audience, scopes }: IConnectedApplication) => {
  const { id, summary, area, parameters, body, files, maxFiles, formFields } = operation;
  const missing = missingScopes(operation, scopes);
  return {
    ...{ operation: id, summary, area, runWith: toolOf(operation, audience) },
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

/** The way into everything the site shows and does for the person of a connection, without a tool for each page. */
@ConnectedTools()
export class BridgeTools {
  constructor(private readonly catalogue: OperationCatalogue) {}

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
    return asText({
      found: found.map((operation) => describe(operation, application)),
      note:
        'When a tool of runWith is not among yours, the person blocked it in this application, or the application ' +
        'still shows the tools of before: then they refresh the connection there and begin a new chat.',
    });
  }
}
