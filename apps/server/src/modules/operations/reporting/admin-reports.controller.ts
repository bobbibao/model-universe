import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import {
  bestCustomersResponseSchema,
  bestProductsResponseSchema,
  type BestQueryDto,
  bestQuerySchema,
  type BusinessReportQueryDto,
  businessReportQuerySchema,
  businessReportResponseSchema,
  distributionsResponseSchema,
  type MonthlyFiguresQueryDto,
  monthlyFiguresQuerySchema,
  monthlyFiguresResponseSchema,
} from './report.dto.js';
import {
  type IBestCustomer,
  type IBestProduct,
  type IDistributions,
  type IMonthlyFigures,
  type IReportRecords,
  REPORT_RECORDS,
} from './report-records.interface.js';
import { type IBusinessReport, ReportsService } from './reports.service.js';

@ApiTags('reports')
@RequirePermission('reports:read')
@Controller({ path: 'admin/reports', version: '1' })
export class AdminReportsController {
  constructor(
    private readonly reports: ReportsService,
    @Inject(REPORT_RECORDS) private readonly records: IReportRecords,
  ) {}

  @Get('business')
  @ApiOperation({ summary: 'Revenue, cost, expenses and profit of a period; this month unless told otherwise' })
  @ApiOkResponse({ standardSchema: businessReportResponseSchema })
  business(@Query({ schema: businessReportQuerySchema }) period: BusinessReportQueryDto): Promise<IBusinessReport> {
    return this.reports.business(periodOf(period));
  }

  @Get('monthly')
  @ApiOperation({ summary: 'Orders placed, new customers and goods received by month, the oldest first' })
  @ApiOkResponse({ standardSchema: monthlyFiguresResponseSchema })
  monthly(
    @Query({ schema: monthlyFiguresQuerySchema }) { months }: MonthlyFiguresQueryDto,
  ): Promise<IMonthlyFigures[]> {
    return this.reports.monthly(months);
  }

  @Get('best-products')
  @ApiOperation({ summary: 'The products sold most often, cancelled orders left out' })
  @ApiOkResponse({ standardSchema: bestProductsResponseSchema })
  bestProducts(@Query({ schema: bestQuerySchema }) { limit }: BestQueryDto): Promise<IBestProduct[]> {
    return this.records.listBestProducts(limit);
  }

  @Get('best-customers')
  @ApiOperation({ summary: 'The customers who bought most, cancelled orders left out' })
  @ApiOkResponse({ standardSchema: bestCustomersResponseSchema })
  bestCustomers(@Query({ schema: bestQuerySchema }) { limit }: BestQueryDto): Promise<IBestCustomer[]> {
    return this.records.listBestCustomers(limit);
  }

  @Get('distributions')
  @ApiOperation({ summary: 'Orders by status, products by category and stock, accounts by role' })
  @ApiOkResponse({ standardSchema: distributionsResponseSchema })
  distributions(): Promise<IDistributions> {
    return this.records.readDistributions();
  }
}
