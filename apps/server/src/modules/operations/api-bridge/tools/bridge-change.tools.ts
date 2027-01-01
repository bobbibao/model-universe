import type { CallToolResult } from '@modelcontextprotocol/server';
import { UseGuards } from '@nestjs/common';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { FILE_PURPOSES, MediaFacade } from '../../../catalog/media/index.js';
import { ChangeLimitGuard } from '../http/change-limit.guard.js';
import { connectedApplication } from '../http/connected-application.js';
import { ApplicationChangesService } from '../services/application-changes.service.js';
import { PictureReader } from '../services/picture.reader.js';
import { attachedFileSchema } from './attached-file.schema.js';
import { asText, preparedAnswer } from './bridge-answer.js';
import { operationSchema } from './bridge.runs.js';
import { ConnectedTools, readTool } from './connected-tools.decorator.js';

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

/** What comes before a change: papers it needs, and the look at it that a person says yes to. */
@ConnectedTools()
@UseGuards(ChangeLimitGuard)
export class BridgeChangeTools {
  constructor(
    private readonly changes: ApplicationChangesService,
    private readonly pictures: PictureReader,
    private readonly media: MediaFacade,
  ) {}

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
      throw new ForbiddenError(
        'This connection may only read. The person can allow more at the shop, or connect again.',
      );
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
      'answers in Vietnamese what will happen, with the numbers of the shop, the tool that does it and a ' +
      'changeId for that, good for ten minutes and this change only.',
    inputSchema: operationSchema,
    ...readTool(),
  })
  async prepareChange(
    { operation: id, input: given }: z.output<typeof operationSchema>,
    { authInfo }: McpContext,
  ): Promise<CallToolResult> {
    return preparedAnswer(await this.changes.prepare(id, given, connectedApplication(authInfo)));
  }

  /** The link to an attached file opens it for everybody, so no answer names it. */
  private contentOf(attached: string | undefined, link: string | undefined): Promise<Uint8Array> {
    if (attached !== undefined && link === undefined) return this.pictures.read(attached, 'The attached photo');
    if (link !== undefined && attached === undefined) return this.pictures.read(link);
    throw new InvalidRequestError('Give either the attached photo or a link to one.');
  }
}
