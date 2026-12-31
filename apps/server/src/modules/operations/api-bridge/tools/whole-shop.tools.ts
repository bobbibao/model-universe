import type { CallToolResult, InputRequiredResult } from '@modelcontextprotocol/server';
import { UseGuards } from '@nestjs/common';
import { type McpContext, Tool } from '@nestjs/mcp';
import type { z } from 'zod';
import { ChangeLimitGuard } from '../http/change-limit.guard.js';
import { BridgeRuns, changeSchema, confirmSchema, operationSchema } from './bridge.runs.js';
import { ConnectedTools, readTool } from './connected-tools.decorator.js';

/** For customers: one tool for each kind of work. Admins have them for each area, see `AreaReadTools`. */
@ConnectedTools()
export class WholeShopTools {
  constructor(private readonly runs: BridgeRuns) {}

  @Tool({
    name: 'read_shop',
    title: 'Read from the shop',
    description:
      'Runs one reading operation of the Model Universe API that find_operation named, with the rights of the person ' +
      'of this connection. It changes nothing.',
    inputSchema: operationSchema,
    ...readTool(),
  })
  readShop(asked: z.output<typeof operationSchema>, context: McpContext): Promise<CallToolResult> {
    return this.runs.read(asked, context);
  }

  @Tool({
    name: 'change_shop',
    title: 'Make an everyday change at once',
    description:
      'Runs one everyday change that find_operation marked with change_shop, with the rights of the person of ' +
      'this connection. It is done at once. What is about money, prices, stock or somebody else is refused here and ' +
      'goes through prepare_change.',
    inputSchema: changeSchema,
    // Some of it overwrites, takes away or ends something, and some asks carriers, payOS or Meta.
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  })
  @UseGuards(ChangeLimitGuard)
  changeShop(asked: z.output<typeof changeSchema>, context: McpContext): Promise<CallToolResult> {
    return this.runs.change(asked, context);
  }

  @Tool({
    name: 'confirm_change',
    title: 'Carry out a prepared change',
    description:
      'Does what prepare_change described, such as a price, an order or money: once, if nothing changed since. Call ' +
      'it only after the person said yes. Where the shop pays or commits a budget it answers a link to a page of the ' +
      'shop, where the person enters a code; never ask for that code. Call it again after they did, to hear what ' +
      'happened.',
    inputSchema: confirmSchema,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  })
  @UseGuards(ChangeLimitGuard)
  confirmChange(
    asked: z.output<typeof confirmSchema>,
    context: McpContext,
  ): Promise<CallToolResult | InputRequiredResult> {
    return this.runs.confirm(asked, context);
  }
}
