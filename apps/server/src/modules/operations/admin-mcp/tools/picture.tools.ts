import { UseFilters, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { type McpContext, Tool } from '@nestjs/mcp';
import { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';
import { attachedFileSchema, ChangeLimitGuard, ConnectedTools } from '../../api-bridge/index.js';
import { ChangePicturesCommand } from '../application/commands/change-pictures/change-pictures.command.js';
import { UploadPicturesCommand } from '../application/commands/upload-pictures/upload-pictures.command.js';
import { MAX_MORE_PICTURES, PICTURE_ACTIONS } from '../domain/gallery.policy.js';
import { ToolProblemFilter } from '../presentation/tool-problem.filter.js';
import {
  type ChangeAnswer,
  changeAnswerSchema,
  contentVersion,
  idempotencyKey,
  pictureLink,
  productId,
} from './change.schema.js';
import { changeAnswerOf, requesterOf, workerOf, writeTool } from './write-tool.js';

const MAX_FILES = 10;

const uploadImagesSchema = z.object({
  images: z
    .array(attachedFileSchema)
    .min(1)
    .max(MAX_FILES)
    .describe(`1 to ${MAX_FILES} pictures the person attached here: JPG, PNG or WebP, up to 5 MB each.`),
});

const uploadedImagesSchema = z.object({
  images: z
    .array(
      z.object({
        url: z.url().describe('Its address in the shop, for change_product_pictures, add_product and edit_product.'),
        mimeType: z.string(),
        sizeBytes: z.int(),
        width: z.int(),
        height: z.int(),
      }),
    )
    .describe('In the order they came.'),
  whatNow: z.string(),
});

const changePicturesSchema = z.object({
  idempotencyKey,
  productId,
  contentVersion,
  action: z
    .enum(PICTURE_ACTIONS)
    .describe(
      'append: add behind the others. replace_main: another main picture, one that is new or one of the others. ' +
        'replace_gallery: these instead of all others; the main one stays. reorder: all pictures of the product in their ' +
        'new order, the main one first. remove: take these out of the others.',
    ),
  pictures: z
    .array(pictureLink)
    .min(1)
    .max(MAX_MORE_PICTURES + 1)
    .describe(
      'Their addresses: what upload_product_images answered, imageUrl and images of get_shop_product, or public https ' +
        'addresses of JPG, PNG or WebP files up to 5 MB.',
    ),
  keepOldMain: z
    .boolean()
    .default(true)
    .describe('For replace_main: true keeps the old main picture as the first of the others.'),
});

/** Pictures of products, from a conversation into the shop. Nothing here changes anything else of a product. */
@ConnectedTools()
@UseGuards(ChangeLimitGuard)
export class PictureTools {
  private readonly adminUrl: string;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<Env, true>,
  ) {
    this.adminUrl = config.get('ADMIN_PUBLIC_URL', { infer: true });
  }

  @Tool({
    name: 'upload_product_images',
    title: 'Upload attached pictures',
    description:
      'Use this first when the person attached pictures for a product. It stores them where everybody may see them and ' +
      'answers their addresses; no product shows them yet. Receipts and papers go through keep_photo instead. The same ' +
      'picture again gets the same address. One that no product takes within a day is deleted.',
    inputSchema: uploadImagesSchema,
    outputSchema: uploadedImagesSchema,
    ...writeTool({ destructiveHint: false, openWorldHint: true }),
    _meta: { 'openai/fileParams': ['images'] },
  })
  @UseFilters(ToolProblemFilter)
  async uploadImages(
    { images: files }: z.output<typeof uploadImagesSchema>,
    context: McpContext,
  ): Promise<z.input<typeof uploadedImagesSchema>> {
    const links = files.map(({ download_url: link }) => link);
    const images = await this.commandBus.execute(new UploadPicturesCommand(links, workerOf(context)));
    return {
      images,
      whatNow:
        'No product shows them yet. For a product that is there, read it with get_shop_product and use ' +
        'change_product_pictures; for a new one, give the addresses to add_product.',
    };
  }

  @Tool({
    name: 'change_product_pictures',
    title: 'Change the pictures of a product',
    description:
      'Adds, replaces, sorts or removes pictures of one product and changes nothing else of it. For a product on sale ' +
      'customers see it at once. No file is deleted, and undo_change takes it back.',
    inputSchema: changePicturesSchema,
    outputSchema: changeAnswerSchema,
    ...writeTool({ destructiveHint: true, openWorldHint: true }),
  })
  @UseFilters(ToolProblemFilter)
  async changePictures(
    { idempotencyKey: key, keepOldMain: isOldMainKept, ...change }: z.output<typeof changePicturesSchema>,
    context: McpContext,
  ): Promise<ChangeAnswer> {
    const requester = requesterOf(key, context);
    const changed = await this.commandBus.execute(new ChangePicturesCommand({ ...change, isOldMainKept }, requester));
    const whatNow = 'It is done. undo_change takes it back while nobody changes the product again.';
    return changeAnswerOf(changed, whatNow, this.adminUrl);
  }
}
