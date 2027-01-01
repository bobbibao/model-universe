import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { InvalidRequestError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AddProductConditionCommand } from '../../application/products/commands/add-product-condition/add-product-condition.command.js';
import { AddProductCommand } from '../../application/products/commands/add-product/add-product.command.js';
import { ArchiveProductCommand } from '../../application/products/commands/archive-product/archive-product.command.js';
import { EditProductCommand } from '../../application/products/commands/edit-product/edit-product.command.js';
import {
  EditProductsInBulkCommand,
  type IBulkResult,
} from '../../application/products/commands/edit-products-in-bulk/edit-products-in-bulk.command.js';
import { UploadProductPicturesCommand } from '../../application/products/commands/upload-product-pictures/upload-product-pictures.command.js';
import { VerifyOwnershipCommand } from '../../application/products/commands/verify-ownership/verify-ownership.command.js';
import { GetProductQuery } from '../../application/products/queries/get-product/get-product.query.js';
import type { IProductView } from '../../application/products/queries/product.view.js';
import type { IEditor } from '../../domain/products/product.entity.js';
import {
  type AddProductConditionDto,
  addProductConditionSchema,
  type AddProductDto,
  addProductSchema,
  bulkResultResponseSchema,
  type EditProductDto,
  editProductSchema,
  type EditProductsInBulkDto,
  editProductsInBulkSchema,
  pictureUrlsResponseSchema,
  productResponseSchema,
  sheetOf,
  type VerifyOwnershipDto,
  verifyOwnershipSchema,
} from '../dto/product.dto.js';

const MAX_PICTURES = 10;
const MAX_PICTURE_BYTES = 5 * 1024 * 1024;

const editorOf = ({ userId, role }: IActor): IEditor => ({ userId, isAdmin: role === 'ADMIN' });

@ApiTags('products')
@Controller({ path: 'admin/products', version: '1' })
export class AdminProductController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post('pictures')
  @RequirePermission('products:draft')
  @UseInterceptors(FilesInterceptor('files', MAX_PICTURES, { limits: { fileSize: MAX_PICTURE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: { files: { type: 'array', items: { type: 'string', format: 'binary' }, maxItems: MAX_PICTURES } },
    },
  })
  @ApiOperation({ summary: 'Upload up to 10 pictures for products; answers with their addresses' })
  @ApiCreatedResponse({ standardSchema: pictureUrlsResponseSchema })
  uploadPictures(@UploadedFiles() files: readonly { readonly buffer: Buffer }[] | undefined): Promise<string[]> {
    if (!files?.length) throw new InvalidRequestError('Choose at least one picture.');
    return this.commandBus.execute(new UploadProductPicturesCommand(files.map(({ buffer }) => buffer)));
  }

  @Post('bulk')
  @HttpCode(200)
  @RequirePermission('products:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({
    summary: 'Make the same change to up to 500 products: all or none; `details` names each one refused',
  })
  @ApiOkResponse({ standardSchema: bulkResultResponseSchema })
  editInBulk(
    @Body({ schema: editProductsInBulkSchema }) { items, changes }: EditProductsInBulkDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IBulkResult> {
    return this.commandBus.execute(new EditProductsInBulkCommand(items, changes, userId));
  }

  @Get(':productId')
  @RequirePermission('products:read')
  @ApiOperation({ summary: 'One product with everything staff see, and the others of its model' })
  @ApiOkResponse({ standardSchema: productResponseSchema })
  get(@Param('productId', { schema: idSchema }) productId: number): Promise<IProductView> {
    return this.queryBus.execute(new GetProductQuery(productId));
  }

  @Post()
  @RequirePermission('products:draft')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a product without stock; what staff add waits for an admin' })
  @ApiCreatedResponse({ standardSchema: productResponseSchema })
  async add(
    @Body({ schema: addProductSchema }) request: AddProductDto,
    @CurrentActor() actor: IActor,
  ): Promise<IProductView> {
    const {
      modelFamilyId,
      itemType,
      conditionNodeIds,
      sellingPriceVnd,
      importPriceVnd,
      isArchived,
      receivedAt = new Date(),
      ...sheet
    } = request;
    const place = { modelFamilyId, itemType, conditionNodeIds };
    const product = { sheet: { ...sheet, receivedAt }, place, sellingPriceVnd, importPriceVnd, isArchived };
    return this.get(await this.commandBus.execute(new AddProductCommand(product, editorOf(actor))));
  }

  @Post(':productId/conditions')
  @RequirePermission('products:draft')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add the model of this product in another condition, hidden until it is published' })
  @ApiCreatedResponse({ standardSchema: productResponseSchema })
  async addCondition(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: addProductConditionSchema }) request: AddProductConditionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IProductView> {
    const {
      itemType,
      conditionNodeIds,
      sellingPriceVnd,
      importPriceVnd,
      sku,
      imageUrl,
      receivedAt = new Date(),
      ...rest
    } = request;
    const sheet = { ...rest, receivedAt };
    const condition = { itemType, conditionNodeIds, sellingPriceVnd, importPriceVnd, sku, imageUrl, sheet };
    return this.get(
      await this.commandBus.execute(new AddProductConditionCommand(productId, condition, editorOf(actor))),
    );
  }

  @Patch(':productId')
  @RequirePermission('products:draft')
  @ApiOperation({
    summary: 'Change a product, publish it for sale or hide it; staff change only what is not on sale yet',
  })
  @ApiOkResponse({ standardSchema: productResponseSchema })
  async edit(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: editProductSchema }) request: EditProductDto,
    @CurrentActor() actor: IActor,
  ): Promise<IProductView> {
    const { itemType, conditionNodeIds, sellingPriceVnd, expectedListPriceVnd, isArchived } = request;
    const changes = {
      sheet: sheetOf(request),
      place: { itemType, conditionNodeIds },
      sellingPriceVnd,
      expectedListPriceVnd,
      isArchived,
    };
    await this.commandBus.execute(new EditProductCommand(productId, changes, editorOf(actor)));
    return this.get(productId);
  }

  @Post(':productId/ownership')
  @HttpCode(200)
  @RequirePermission('products:verify-ownership')
  @ApiOperation({ summary: 'Record the proof that the shop owns the goods, so that customers can hold them' })
  @ApiOkResponse({ standardSchema: productResponseSchema })
  async verifyOwnership(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: verifyOwnershipSchema }) { reference }: VerifyOwnershipDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IProductView> {
    await this.commandBus.execute(new VerifyOwnershipCommand(productId, reference, userId));
    return this.get(productId);
  }

  @Delete(':productId')
  @HttpCode(204)
  @RequirePermission('products:manage')
  @ApiOperation({ summary: 'Take a product off sale; it is archived, never deleted' })
  @ApiNoContentResponse()
  archive(
    @Param('productId', { schema: idSchema }) productId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new ArchiveProductCommand(productId, userId));
  }
}
