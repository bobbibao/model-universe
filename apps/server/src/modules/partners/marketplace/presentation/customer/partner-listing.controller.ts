import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvalidRequestError } from '#common/domain/errors.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CreateListingCommand } from '../../application/listings/commands/create-listing/create-listing.command.js';
import { EditListingCommand } from '../../application/listings/commands/edit-listing/edit-listing.command.js';
import { HideOwnListingCommand } from '../../application/listings/commands/hide-own-listing/hide-own-listing.command.js';
import { SubmitListingCommand } from '../../application/listings/commands/submit-listing/submit-listing.command.js';
import { UploadListingPhotosCommand } from '../../application/listings/commands/upload-listing-photos/upload-listing-photos.command.js';
import { GetListingQuery } from '../../application/listings/queries/get-listing/get-listing.query.js';
import {
  type IListingList,
  ListListingsQuery,
} from '../../application/listings/queries/list-listings/list-listings.query.js';
import type { IListingView } from '../../application/listings/queries/listing.view.js';
import type { IListingPhoto } from '../../domain/listing-photo.js';
import {
  contentOf,
  type CreateListingDto,
  createListingSchema,
  listingListResponseSchema,
  listingResponseSchema,
  type OwnListingActionDto,
  ownListingActionSchema,
  photoConsentSchema,
  photosResponseSchema,
} from '../dto/listing.dto.js';
import { offsetSchema } from '../dto/partner.dto.js';

const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

interface IUploadedFile {
  readonly buffer: Buffer;
  readonly originalname: string;
}

const toCommand = (listingId: number, sellerUserId: number, dto: OwnListingActionDto): Command<void> => {
  const { expectedVersion } = dto;
  switch (dto.action) {
    case 'edit': {
      const { photoIds, expectedStock } = dto;
      const edit = { content: contentOf(dto), photoIds, expectedVersion, expectedStock };
      return new EditListingCommand(listingId, sellerUserId, edit);
    }
    case 'submit':
      return new SubmitListingCommand(listingId, sellerUserId, expectedVersion);
    case 'hide':
      return new HideOwnListingCommand(listingId, sellerUserId, expectedVersion);
  }
};

/** The seller's own goods; someone else's listing is a 404. */
@ApiTags('marketplace')
@SignedIn()
@Controller({ path: 'partners/listings', version: '1' })
export class PartnerListingController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The own listings, the last changed first' })
  @ApiOkResponse({ standardSchema: listingListResponseSchema })
  list(
    @Query('offset', { schema: offsetSchema }) offset: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IListingList> {
    return this.queryBus.execute(new ListListingsQuery(offset, userId));
  }

  @Get(':listingId')
  @ApiOperation({ summary: 'One own listing with its photos and history' })
  @ApiOkResponse({ standardSchema: listingResponseSchema })
  get(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IListingView> {
    return this.queryBus.execute(new GetListingQuery(listingId, userId));
  }

  @Post('photos')
  @HttpCode(200)
  @UseInterceptors(FilesInterceptor('files', MAX_PHOTOS, { limits: { fileSize: MAX_PHOTO_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files', 'publicationConsent'],
      properties: {
        files: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: MAX_PHOTOS },
        publicationConsent: { type: 'string', enum: ['true'] },
      },
    },
  })
  @ApiOperation({ summary: 'Upload up to 10 pictures of the goods, with the consent to publish them' })
  @ApiOkResponse({ standardSchema: photosResponseSchema })
  upload(
    @UploadedFiles() files: readonly IUploadedFile[] | undefined,
    @Body({ schema: photoConsentSchema }) _consent: object,
    @CurrentActor() { userId }: IActor,
  ): Promise<readonly IListingPhoto[]> {
    if (!files?.length) throw new InvalidRequestError('Choose at least one picture.');
    const pictures = files.map(({ buffer, originalname }) => ({ bytes: buffer, originalName: originalname }));
    return this.commandBus.execute(new UploadListingPhotosCommand(userId, pictures));
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Write a new listing, as a draft' })
  @ApiCreatedResponse({ standardSchema: listingResponseSchema })
  async create(
    @Body({ schema: createListingSchema }) request: CreateListingDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() actor: IActor,
  ): Promise<IListingView> {
    const command = new CreateListingCommand(actor.userId, requestKey, contentOf(request), request.photoIds);
    return this.get(await this.commandBus.execute(command), actor);
  }

  @Post(':listingId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Correct a listing, send it to the review, or take it back' })
  @ApiOkResponse({ standardSchema: listingResponseSchema })
  async act(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @Body({ schema: ownListingActionSchema }) action: OwnListingActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IListingView> {
    await this.commandBus.execute(toCommand(listingId, actor.userId, action));
    return this.get(listingId, actor);
  }
}
