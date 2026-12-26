import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { RemoveSupplierCommand } from '../../application/suppliers/commands/remove-supplier/remove-supplier.command.js';
import { SaveSupplierCommand } from '../../application/suppliers/commands/save-supplier/save-supplier.command.js';
import { ListSupplierOptionsQuery } from '../../application/suppliers/queries/list-supplier-options/list-supplier-options.query.js';
import { ListSuppliersQuery } from '../../application/suppliers/queries/list-suppliers/list-suppliers.query.js';
import type { ISupplier } from '../../domain/suppliers/supplier.js';
import {
  type ListSuppliersDto,
  listSuppliersSchema,
  type SaveSupplierDto,
  saveSupplierSchema,
  supplierOptionsResponseSchema,
  supplierPageResponseSchema,
  supplierResponseSchema,
} from '../dto/supplier.dto.js';

@ApiTags('inventory')
@Controller({ path: 'admin/suppliers', version: '1' })
export class SupplierController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'Suppliers; q searches names and contacts' })
  @ApiOkResponse({ standardSchema: supplierPageResponseSchema })
  list(@Query({ schema: listSuppliersSchema }) search: ListSuppliersDto): Promise<IPage<ISupplier>> {
    return this.queryBus.execute(new ListSuppliersQuery(search));
  }

  @Get('options')
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'The suppliers the shop still buys from, by name' })
  @ApiOkResponse({ standardSchema: supplierOptionsResponseSchema })
  options(): Promise<ISupplier[]> {
    return this.queryBus.execute(new ListSupplierOptionsQuery());
  }

  @Post()
  @RequirePermission('inventory:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Add a supplier' })
  @ApiCreatedResponse({ standardSchema: supplierResponseSchema })
  create(@Body({ schema: saveSupplierSchema }) supplier: SaveSupplierDto): Promise<ISupplier> {
    return this.commandBus.execute(new SaveSupplierCommand(supplier));
  }

  @Put(':supplierId')
  @RequirePermission('inventory:manage')
  @ApiOperation({ summary: 'Change a supplier' })
  @ApiOkResponse({ standardSchema: supplierResponseSchema })
  update(
    @Param('supplierId', { schema: idSchema }) supplierId: number,
    @Body({ schema: saveSupplierSchema }) supplier: SaveSupplierDto,
  ): Promise<ISupplier> {
    return this.commandBus.execute(new SaveSupplierCommand(supplier, supplierId));
  }

  @Delete(':supplierId')
  @HttpCode(204)
  @RequirePermission('inventory:manage')
  @ApiOperation({ summary: 'Delete a supplier without products and receipts' })
  @ApiNoContentResponse()
  remove(@Param('supplierId', { schema: idSchema }) supplierId: number): Promise<void> {
    return this.commandBus.execute(new RemoveSupplierCommand(supplierId));
  }
}
