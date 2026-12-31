import { UseGuards } from '@nestjs/common';
import { type McpContext, McpRegistry } from '@nestjs/mcp';
import type { z } from 'zod';
import { ChangeLimitGuard } from '../http/change-limit.guard.js';
import { AREA_TOOLS } from '../policies/area.policy.js';
import { BridgeRuns, changeSchema, confirmSchema } from './bridge.runs.js';
import { ConnectedTools } from './connected-tools.decorator.js';

/** Some of the work overwrites, takes away or ends something. */
const CHANGES = { readOnlyHint: false, destructiveHint: true, idempotentHint: true } as const;

/** For admins: the tools to change each area of the admin site, at once or after a yes to what was prepared. */
@ConnectedTools()
@UseGuards(ChangeLimitGuard)
export class AreaChangeTools {
  constructor(registry: McpRegistry, runs: BridgeRuns) {
    for (const { name, label, atOnce } of Object.values(AREA_TOOLS)) {
      if (atOnce !== null)
        registry.register({
          host: AreaChangeTools,
          kind: 'tool',
          name: `change_${name}`,
          options: {
            title: `Change at once: ${label}`,
            description:
              `Runs one everyday change about ${label} that find_operation marked with change_${name}, with the ` +
              'rights of the person of this connection. It is done at once. What needs a yes first is refused here ' +
              'and goes through prepare_change.',
            inputSchema: changeSchema,
            annotations: { ...CHANGES, openWorldHint: atOnce === 'outside' },
          },
          handler: (asked: z.output<typeof changeSchema>, context: McpContext) => runs.change(asked, context),
        });
      registry.register({
        host: AreaChangeTools,
        kind: 'tool',
        name: `confirm_${name}`,
        options: {
          title: `Carry out a prepared change: ${label}`,
          description:
            `Does what prepare_change described about ${label}: once, if nothing changed since. Call it only after ` +
            'the person said yes. Where the shop pays or commits a budget it answers a link to a page of the shop, ' +
            'where the person enters a code; never ask for that code. Call it again after they did, to hear what ' +
            'happened.',
          inputSchema: confirmSchema,
          annotations: { ...CHANGES, openWorldHint: true },
        },
        handler: (asked: z.output<typeof confirmSchema>, context: McpContext) => runs.confirm(asked, context),
      });
    }
  }
}
