import { Body, Controller, Get, Param, Post, Put, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { IPageRequest } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { MediaFacade } from '../../media/index.js';
import { MAX_IMAGES } from '../dto/fields.js';
import {
  type ListPartsDto,
  listPartsSchema,
  type PartHistoryDto,
  partHistoryQuerySchema,
  partHistoryResponseSchema,
  type PartPageDto,
  partPageResponseSchema,
} from '../dto/part-list.dto.js';
import {
  type AddPartDto,
  addPartSchema,
  type EditPartDto,
  editPartSchema,
  type PartDto,
  partPicturesResponseSchema,
  partResponseSchema,
} from '../dto/part.dto.js';
import { PartEditorService } from '../services/part-editor.service.js';
import { partUserOf } from '../policies/part-rights.policy.js';
import { PartsService } from '../services/parts.service.js';

const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
/** The cover and the others. */
const MAX_PICTURES = MAX_IMAGES + 1;

@ApiTags('parts')
@Controller({ path: 'admin/parts', version: '1' })
export class AdminPartsController {
  constructor(
    private readonly parts: PartsService,
    private readonly editor: PartEditorService,
    private readonly media: MediaFacade,
  ) {}

  @Get()
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'Loose parts, hidden ones and drafts included; costs only for those who may see them' })
  @ApiOkResponse({ standardSchema: partPageResponseSchema })
  list(@Query({ schema: listPartsSchema }) query: ListPartsDto, @CurrentActor() actor: IActor): Promise<PartPageDto> {
    return this.parts.list(query, partUserOf(actor));
  }

  @Post('pictures')
  @RequirePermission('parts:draft')
  @UseInterceptors(FilesInterceptor('files', MAX_PICTURES, { limits: { fileSize: MAX_PICTURE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: { files: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: MAX_PICTURES } },
    },
  })
  @ApiOperation({ summary: 'Upload up to 11 photos for parts, categories or models; answers with their addresses' })
  @ApiCreatedResponse({ standardSchema: partPicturesResponseSchema })
  async uploadPictures(@UploadedFiles() files: readonly { readonly buffer: Buffer }[] | undefined): Promise<string[]> {
    if (!files?.length) throw new InvalidRequestError('Choose at least one picture.');
    const urls: string[] = [];
    try {
      for (const { buffer } of files) urls.push(await this.media.savePublicPicture(buffer));
    } catch (error) {
      await Promise.all(urls.map((url) => this.media.removePublicPicture(url)));
      throw error;
    }
    return urls;
  }

  @Get(':partId')
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'One part with its stock' })
  @ApiOkResponse({ standardSchema: partResponseSchema })
  get(@Param('partId', { schema: idSchema }) partId: number, @CurrentActor() actor: IActor): Promise<PartDto> {
    return this.parts.get(partId, partUserOf(actor));
  }

  @Get(':partId/history')
  @RequirePermission('parts:manage')
  @ApiOperation({ summary: 'Who changed the price, status, categories or anything else of a part, and when' })
  @ApiOkResponse({ standardSchema: partHistoryResponseSchema })
  listHistory(
    @Param('partId', { schema: idSchema }) partId: number,
    @Query({ schema: partHistoryQuerySchema }) page: IPageRequest,
  ): Promise<PartHistoryDto> {
    return this.parts.listHistory(partId, page);
  }

  @Post()
  @RequirePermission('parts:draft')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a part, with the units on the shelf; what staff add is a draft without a price' })
  @ApiCreatedResponse({ standardSchema: partResponseSchema })
  async add(@Body({ schema: addPartSchema }) part: AddPartDto, @CurrentActor() actor: IActor): Promise<PartDto> {
    const user = partUserOf(actor);
    return this.parts.get(await this.editor.add(part, user), user);
  }

  @Put(':partId')
  @RequirePermission('parts:draft')
  @ApiOperation({ summary: 'Save the sheet of a part; staff change only photos, texts and models once it was on sale' })
  @ApiOkResponse({ standardSchema: partResponseSchema })
  async edit(
    @Param('partId', { schema: idSchema }) partId: number,
    @Body({ schema: editPartSchema }) part: EditPartDto,
    @CurrentActor() actor: IActor,
  ): Promise<PartDto> {
    const user = partUserOf(actor);
    await this.editor.edit(partId, part, user);
    return this.parts.get(partId, user);
  }
}
