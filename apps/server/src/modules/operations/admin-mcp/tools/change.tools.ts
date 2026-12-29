import { UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { type McpContext, Tool } from '@nestjs/mcp';
import type { Env } from '#platform/config/env.schema.js';
import { AddDraftCommand } from '../application/commands/add-draft/add-draft.command.js';
import { EditContentCommand } from '../application/commands/edit-content/edit-content.command.js';
import { ProposePriceCommand } from '../application/commands/propose-price/propose-price.command.js';
import { ProposeStockCommand } from '../application/commands/propose-stock/propose-stock.command.js';
import { UndoChangeCommand } from '../application/commands/undo-change/undo-change.command.js';
import type { IRecordedChange, IRequester } from '../application/services/change.recorder.js';
import { ChangeLimitGuard } from '../http/change-limit.guard.js';
import { connectedApplication } from '../http/connected-application.js';
import { AdminTools, PROPOSALS_PAGE, writeTool } from './admin-tools.decorator.js';
import {
  type AddProductToolDto,
  addProductToolSchema,
  type ChangeAnswer,
  changeAnswerSchema,
  type EditProductToolDto,
  editProductToolSchema,
  type ProposePriceToolDto,
  proposePriceToolSchema,
  type ProposeStockToolDto,
  proposeStockToolSchema,
  type UndoChangeToolDto,
  undoChangeToolSchema,
} from './change.schema.js';

type Pictures = [string, ...string[]];

/** What the assistants of admins may change. Nothing here deletes, publishes, or changes a price or the stock. */
@AdminTools()
@UseGuards(ChangeLimitGuard)
export class ChangeTools {
  private readonly shopUrl: string;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'add_product',
    title: 'Add a product as a draft',
    description:
      'Adds a product no customer sees. An admin looks at it on the admin site and publishes it there; no tool can. It ' +
      'has no stock. A model in another condition is a product of its own.',
    inputSchema: addProductToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: true }),
  })
  async addProduct(asked: AddProductToolDto, context: McpContext): Promise<ChangeAnswer> {
    const { idempotencyKey, sellingPriceVnd, pictures, condition: itemType, conditionNodeIds, ...sheet } = asked;
    const draft = {
      ...{ sheet, sellingPriceVnd, place: { itemType, conditionNodeIds } },
      pictures: pictures as Pictures,
    };
    const added = await this.commandBus.execute(new AddDraftCommand(draft, this.requester(idempotencyKey, context)));
    return this.answerOf(added, 'It is a draft. An admin checks and publishes it on its page of the admin site.');
  }

  @Tool({
    name: 'edit_product',
    title: 'Change what a product says',
    description:
      'Changes names, texts, brand, scale, category, condition or pictures. For a product on sale customers see it at ' +
      'once. Name, brand, scale, code, category and descriptions belong to the model: its other conditions change too. ' +
      'Prices and stock have tools of their own.',
    inputSchema: editProductToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: true, openWorldHint: true }),
  })
  async editProduct(
    { idempotencyKey, productId, contentVersion, changes }: EditProductToolDto,
    context: McpContext,
  ): Promise<ChangeAnswer> {
    const { pictures, condition: itemType, ...named } = changes;
    const content = { ...named, ...(itemType && { itemType }) };
    const edit = { productId, contentVersion, content, pictures: pictures as Pictures | undefined };
    const edited = await this.commandBus.execute(new EditContentCommand(edit, this.requester(idempotencyKey, context)));
    return this.answerOf(edited, 'It is done. undo_change takes it back while nobody changes these texts again.');
  }

  @Tool({
    name: 'propose_price',
    title: 'Propose a price',
    description:
      'Proposes a new selling price. Nothing changes: an admin approves it on the admin site or not. The answer has the ' +
      'list price and the buyback price as the shop computes them; name those to the person, compute none yourself.',
    inputSchema: proposePriceToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: false }),
  })
  async proposePrice({ idempotencyKey, ...proposal }: ProposePriceToolDto, context: McpContext): Promise<ChangeAnswer> {
    const requester = this.requester(idempotencyKey, context);
    return this.answerOf(await this.commandBus.execute(new ProposePriceCommand(proposal, requester)), this.waits);
  }

  @Tool({
    name: 'propose_stock_change',
    title: 'Propose a stock correction',
    description:
      'Proposes the number somebody counted. Nothing changes: an admin approves it on the admin site or not. Goods that ' +
      'come in from a supplier are no correction; an admin takes them in on the admin site.',
    inputSchema: proposeStockToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: false }),
  })
  async proposeStockChange(
    { idempotencyKey, ...proposal }: ProposeStockToolDto,
    context: McpContext,
  ): Promise<ChangeAnswer> {
    const requester = this.requester(idempotencyKey, context);
    return this.answerOf(await this.commandBus.execute(new ProposeStockCommand(proposal, requester)), this.waits);
  }

  @Tool({
    name: 'undo_change',
    title: 'Take a change back',
    description:
      'Takes back a draft, an edit or an open proposal made for the same admin, if nobody changed it since. A draft ' +
      'stays hidden and leaves the list of those that wait; nothing is deleted. An approved price or stock is taken ' +
      'back with a new proposal.',
    inputSchema: undoChangeToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: true, openWorldHint: false }),
  })
  async undoChange({ idempotencyKey, changeId }: UndoChangeToolDto, context: McpContext): Promise<ChangeAnswer> {
    const requester = this.requester(idempotencyKey, context);
    return this.answerOf(
      await this.commandBus.execute(new UndoChangeCommand(changeId, requester)),
      'It is taken back.',
    );
  }

  private get waits(): string {
    return `Nothing changed yet. An admin approves it or not at ${this.shopUrl}${PROPOSALS_PAGE}.`;
  }

  private requester(key: string, { authInfo }: McpContext): IRequester {
    const { application, connectionId, userId } = connectedApplication(authInfo);
    return { key, by: { application, connectionId, userId } };
  }

  private answerOf(
    { id, productId, contentVersion, isRepeated, ...change }: IRecordedChange,
    whatNow: string,
  ): ChangeAnswer {
    return {
      ...{ changeId: id, productId, contentVersion, isRepeated, whatNow },
      adminUrl: `${this.shopUrl}/admin/products/${productId}`,
      before: change.before,
      after: change.after,
    };
  }
}
