import {
  type CallToolResult,
  type ClientCapabilities,
  CLIENT_CAPABILITIES_META_KEY,
  inputRequired,
  type InputRequiredResult,
} from '@modelcontextprotocol/server';
import { UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';
import { FILE_PURPOSES, MediaFacade } from '../../../catalog/media/index.js';
import { ChangeLimitGuard } from '../http/change-limit.guard.js';
import { connectedApplication } from '../http/connected-application.js';
import { ApplicationChangesService } from '../services/application-changes.service.js';
import { PictureReader } from '../services/picture.reader.js';
import { attachedFileSchema } from './attached-file.schema.js';
import { asText, outcomeAnswer, preparedAnswer } from './bridge-answer.js';
import { ConnectedTools, readTool } from './connected-tools.decorator.js';

/** Where a person enters the code of their authenticator app for one change. */
const CONFIRM_PAGE = '/admin/ai/connections/confirm';

const operation = z.string().max(100).describe('The id from find_operation, such as "AdminOrder.confirm".');
const input = z
  .record(z.string(), z.unknown())
  .default({})
  .describe('All inputs find_operation names, in one object: { "orderId": 12 }.');
const changeShopSchema = z.object({
  operation,
  input,
  idempotencyKey: z.uuid().describe('A new UUID for each change. Send the same one again only to repeat a lost call.'),
});
const prepareChangeSchema = z.object({ operation, input });
const keepPhotoSchema = z.object({
  photo: attachedFileSchema
    .optional()
    .describe('The photo the person attached here: JPG, PNG or WebP, up to 5 MB. Left out when there is a link.'),
  link: z
    .url({ protocol: /^https$/ })
    .optional()
    .describe('In place of an attached photo: a public address of a JPG, PNG or WebP picture up to 5 MB.'),
  purpose: z.enum(FILE_PURPOSES).describe('What it shows. "refund_transfer": the receipt of a refund.'),
  idempotencyKey: z.uuid().describe('A new UUID for each photo.'),
});
const confirmChangeSchema = z.object({ changeId: z.uuid().describe('From prepare_change.') });

/** Applications that can open a page for a person themselves; the others give the link in words. */
const opensPages = ({ server }: McpContext): boolean => {
  const envelope = server.mcpReq.envelope as
    { readonly [CLIENT_CAPABILITIES_META_KEY]?: ClientCapabilities } | undefined;
  return envelope?.[CLIENT_CAPABILITIES_META_KEY]?.elicitation?.url !== undefined;
};

/** Everything the site does for the person of a connection, with the confirmations of `change-rules.policy.ts`. */
@ConnectedTools()
@UseGuards(ChangeLimitGuard)
export class BridgeChangeTools {
  private readonly shopUrl: string;

  constructor(
    private readonly changes: ApplicationChangesService,
    private readonly pictures: PictureReader,
    private readonly media: MediaFacade,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'change_shop',
    title: 'Make an everyday change at once',
    description:
      'Runs one everyday change that find_operation marked with change_shop, with the rights of the person of ' +
      'this connection. It is done at once. What is about money, prices, stock or somebody else is refused here and ' +
      'goes through prepare_change.',
    inputSchema: changeShopSchema,
    // Some of it overwrites, takes away or ends something, and some asks carriers, payOS or Meta.
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  })
  async changeShop(
    { operation: id, input: given, idempotencyKey }: z.output<typeof changeShopSchema>,
    { authInfo }: McpContext,
  ): Promise<CallToolResult> {
    return outcomeAnswer(await this.changes.doAtOnce(id, given, idempotencyKey, connectedApplication(authInfo)));
  }

  @Tool({
    name: 'keep_photo',
    title: 'Keep a photo for the papers of the shop',
    description:
      'Takes a photo the person attached, or one from a link, and keeps it where only the shop sees it: the receipt of a ' +
      'transfer, the inspection of goods, the papers of a pawn. Answers the number that inputs such as photoIds and ' +
      'evidenceIds want. Never put such a photo at a public address first. Pictures of products do not belong here: ' +
      'everybody may see those.',
    inputSchema: keepPhotoSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    _meta: { 'openai/fileParams': ['photo'] },
  })
  async keepPhoto(
    { photo, link, purpose, idempotencyKey: uploadId }: z.output<typeof keepPhotoSchema>,
    { authInfo }: McpContext,
  ): Promise<CallToolResult> {
    const { userId, scopes, audience } = connectedApplication(authInfo);
    if (!scopes.some((scope) => scope.endsWith(':write')))
      throw new ForbiddenError('This connection may only read. The person can connect again and allow more.');
    const content = await this.contentOf(photo?.download_url, link);
    const { id } = await this.media.savePrivateFile(
      { userId, isAdmin: audience === 'admin' },
      { uploadId, purpose, name: 'photo' },
      content,
    );
    return asText({ fileId: id });
  }

  @Tool({
    name: 'prepare_change',
    title: 'Prepare a change and show what it would do',
    description:
      'The first of two steps for a change that find_operation marked with prepare_change. It changes nothing. It ' +
      'answers in Vietnamese what will happen, with the numbers of the shop, and a changeId for confirm_change that ' +
      'is good for ten minutes and this change only.',
    inputSchema: prepareChangeSchema,
    ...readTool(),
  })
  async prepareChange(
    { operation: id, input: given }: z.output<typeof prepareChangeSchema>,
    { authInfo }: McpContext,
  ): Promise<CallToolResult> {
    return preparedAnswer(await this.changes.prepare(id, given, connectedApplication(authInfo)));
  }

  @Tool({
    name: 'confirm_change',
    title: 'Carry out a prepared change',
    description:
      'Does what prepare_change described, such as a price, an order or money: once, if nothing changed since. Call ' +
      'it only after the person said yes. Where the shop pays or commits a budget it answers a link to a page of the ' +
      'shop, where the person enters a code; never ask for that code. Call it again after they did, to hear what ' +
      'happened.',
    inputSchema: confirmChangeSchema,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  })
  async confirmChange(
    { changeId }: z.output<typeof confirmChangeSchema>,
    context: McpContext,
  ): Promise<CallToolResult | InputRequiredResult> {
    const outcome = await this.changes.confirm(changeId, connectedApplication(context.authInfo));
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
        'The person has not confirmed it yet. Give them this link: they look at the change there and enter the code of ' +
        'their authenticator app. Then call confirm_change again.',
    });
  }

  /** The link to an attached file opens it for everybody, so no answer names it. */
  private contentOf(attached: string | undefined, link: string | undefined): Promise<Uint8Array> {
    if (attached !== undefined && link === undefined) return this.pictures.read(attached, 'The attached photo');
    if (link !== undefined && attached === undefined) return this.pictures.read(link);
    throw new InvalidRequestError('Give either the attached photo or a link to one.');
  }
}
