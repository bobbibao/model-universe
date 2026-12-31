import { type McpContext, McpRegistry } from '@nestjs/mcp';
import { z } from 'zod';
import { InvalidRequestError } from '#common/domain/errors.js';
import { AREA_TOOLS, RETIRED_ADMIN_TOOLS } from '../policies/area.policy.js';
import { BridgeRuns, operationSchema } from './bridge.runs.js';
import { ConnectedTools, readTool } from './connected-tools.decorator.js';

/** For admins: a tool to read each area of the admin site, so that they can allow or block it by itself. */
@ConnectedTools()
export class AreaReadTools {
  constructor(registry: McpRegistry, runs: BridgeRuns) {
    for (const { name, label } of Object.values(AREA_TOOLS))
      registry.register({
        host: AreaReadTools,
        kind: 'tool',
        name: `read_${name}`,
        options: {
          title: `Read ${label}`,
          description:
            `Runs one reading operation about ${label} that find_operation marked with read_${name}, with the ` +
            'rights of the person of this connection. It changes nothing.',
          inputSchema: operationSchema,
          ...readTool(),
        },
        handler: (asked: z.output<typeof operationSchema>, context: McpContext) => runs.read(asked, context),
      });
    // `connectedEndpoint()` lists none of these.
    for (const name of RETIRED_ADMIN_TOOLS)
      registry.register({
        host: AreaReadTools,
        kind: 'tool',
        name,
        options: { title: 'No longer there', inputSchema: z.looseObject({}), ...readTool() },
        handler: () => {
          throw new InvalidRequestError(
            `${name} is no longer there: each area has tools of its own now, such as read_orders. Ask the person to ` +
              'refresh the tools of this connection, or to disconnect it and connect again, and to begin a new chat.',
          );
        },
      });
  }
}
