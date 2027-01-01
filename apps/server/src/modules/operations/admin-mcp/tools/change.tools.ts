import { UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { type McpContext, Tool } from '@nestjs/mcp';
import type { Env } from '#platform/config/env.schema.js';
import { AddDraftCommand } from '../application/commands/add-draft/add-draft.command.js';
import { EditContentCommand } from '../application/commands/edit-content/edit-content.command.js';
import { ProposePriceCommand } from '../application/commands/propose-price/propose-price.command.js';
import { ProposeStockCommand } from '../application/commands/propose-stock/propose-stock.command.js';
import { UndoChangeCommand } from '../application/commands/undo-change/undo-change.command.js';
import type { IRecordedChange } from '../application/services/change.recorder.js';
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
import { ChangeLimitGuard, ConnectedTools } from '../../api-bridge/index.js';
import { ToolProblemFilter } from '../presentation/tool-problem.filter.js';
import { changeAnswerOf, PROPOSALS_PAGE, requesterOf, writeTool } from './write-tool.js';

type Pictures = [string, ...string[]];

/**
 * What the assistants of admins may change without a confirmation. Nothing here deletes, publishes, or changes a price or
 * the stock: the bridge does that, with one.
 */
@ConnectedTools()
@UseGuards(ChangeLimitGuard)
export class ChangeTools {
  private readonly adminUrl: string;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<Env, true>,
  ) {
    this.adminUrl = config.get('ADMIN_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'add_product',
    title: 'Add a product as a draft',
    description:
      'Adds a product no customer sees, without stock. To publish it later the person does so on the admin site, or ' +
      'here with AdminProduct.edit and isArchived false, through prepare_change and confirm_products. A model in ' +
      'another condition is a product of its own. Pictures the person attached go through upload_product_images first.',
    inputSchema: addProductToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: true }),
  })
  @UseFilters(ToolProblemFilter)
  async addProduct(asked: AddProductToolDto, context: McpContext): Promise<ChangeAnswer> {
    const { idempotencyKey, sellingPriceVnd, pictures, condition: itemType, conditionNodeIds, ...sheet } = asked;
    const draft = {
      // The assistant is not asked whether it is a kit or a Metal Build; the admin says so.
      ...{ sheet: { ...sheet, modelKind: null }, sellingPriceVnd, place: { itemType, conditionNodeIds } },
      pictures: pictures as Pictures,
    };
    const added = await this.commandBus.execute(new AddDraftCommand(draft, requesterOf(idempotencyKey, context)));
    return this.answerOf(
      added,
      'It is a draft. The person checks it on its page of the admin site, and publishes it there or asks for it here.',
    );
  }

  @Tool({
    name: 'edit_product',
    title: 'Change what a product says',
    description:
      'Changes names, texts, brand, scale, category, condition or pictures. For a product on sale customers see it at ' +
      'once. Name, brand, scale, code, category and descriptions belong to the model: its other conditions change too. ' +
      'Prices and stock have tools of their own, and so have pictures: to add, replace, sort or remove some, use ' +
      'change_product_pictures.',
    inputSchema: editProductToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: true, openWorldHint: true }),
  })
  @UseFilters(ToolProblemFilter)
  async editProduct(
    { idempotencyKey, productId, contentVersion, changes }: EditProductToolDto,
    context: McpContext,
  ): Promise<ChangeAnswer> {
    const { pictures, condition: itemType, ...named } = changes;
    const content = { ...named, ...(itemType && { itemType }) };
    const edit = { productId, contentVersion, content, pictures: pictures as Pictures | undefined };
    const edited = await this.commandBus.execute(new EditContentCommand(edit, requesterOf(idempotencyKey, context)));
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
    const requester = requesterOf(idempotencyKey, context);
    return this.answerOf(await this.commandBus.execute(new ProposePriceCommand(proposal, requester)), this.waits);
  }

  @Tool({
    name: 'propose_stock_change',
    title: 'Propose a stock correction',
    description:
      'Proposes the number somebody counted. Nothing changes: an admin approves it on the admin site or not. Goods that ' +
      'come in from a supplier are no correction: Stock.receive takes them in, through prepare_change.',
    inputSchema: proposeStockToolSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: false }),
  })
  async proposeStockChange(
    { idempotencyKey, ...proposal }: ProposeStockToolDto,
    context: McpContext,
  ): Promise<ChangeAnswer> {
    const requester = requesterOf(idempotencyKey, context);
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
    const requester = requesterOf(idempotencyKey, context);
    return this.answerOf(
      await this.commandBus.execute(new UndoChangeCommand(changeId, requester)),
      'It is taken back.',
    );
  }

  private get waits(): string {
    return `Nothing changed yet. An admin approves it or not at ${this.adminUrl}${PROPOSALS_PAGE}.`;
  }

  private answerOf(change: IRecordedChange, whatNow: string): ChangeAnswer {
    return changeAnswerOf(change, whatNow, this.adminUrl);
  }
}
