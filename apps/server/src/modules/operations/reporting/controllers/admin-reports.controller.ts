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
  waitingWorkResponseSchema,
} from '../dto/report.dto.js';
import {
  type IBestCustomer,
  type IBestProduct,
  type IDistributions,
  type IMonthlyFigures,
  type IReportRecords,
  type IWaitingWork,
  REPORT_RECORDS,
} from '../interfaces/report-records.interface.js';
import { CustomerStatisticsReport } from '../reports/customer-statistics.report.js';
import { PlacedOrdersReport } from '../reports/placed-orders.report.js';
import { ProductStatisticsReport } from '../reports/product-statistics.report.js';
import { type IBusinessReport, ReportsService } from '../services/reports.service.js';
import {
  type CustomerStatisticsDto,
  customerStatisticsResponseSchema,
  type PlacedOrdersDto,
  placedOrdersResponseSchema,
  type ProductStatisticsDto,
  productStatisticsResponseSchema,
} from '../dto/statistics.dto.js';

@ApiTags('reports')
@RequirePermission('reports:read')
@Controller({ path: 'admin/reports', version: '1' })
export class AdminReportsController {
  constructor(
    private readonly reports: ReportsService,
    @Inject(REPORT_RECORDS) private readonly records: IReportRecords,
    private readonly orders: PlacedOrdersReport,
    private readonly products: ProductStatisticsReport,
    private readonly customers: CustomerStatisticsReport,
  ) {}

  @Get('waiting-work')
  @RequirePermission('notifications:read')
  @ApiOperation({ summary: 'How much work waits for the shop besides its orders, for the board of the day' })
  @ApiOkResponse({ standardSchema: waitingWorkResponseSchema })
  waitingWork(): Promise<IWaitingWork> {
    return this.records.countWaitingWork();
  }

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

  @Get('placed-orders')
  @ApiOperation({ summary: 'Visits, orders placed, discounts and handling of a period, beside the one before' })
  @ApiOkResponse({ standardSchema: placedOrdersResponseSchema })
  placedOrders(@Query({ schema: businessReportQuerySchema }) period: BusinessReportQueryDto): Promise<PlacedOrdersDto> {
    return this.orders.of(periodOf(period));
  }

  @Get('products')
  @ApiOperation({ summary: 'What sells, what is only looked at, and what lies on the shelf' })
  @ApiOkResponse({ standardSchema: productStatisticsResponseSchema })
  productStatistics(
    @Query({ schema: businessReportQuerySchema }) period: BusinessReportQueryDto,
  ): Promise<ProductStatisticsDto> {
    return this.products.of(periodOf(period));
  }

  @Get('customers')
  @ApiOperation({ summary: 'Every customer with a segment, the cohorts, and checkouts nobody paid' })
  @ApiOkResponse({ standardSchema: customerStatisticsResponseSchema })
  customerStatistics(
    @Query({ schema: businessReportQuerySchema }) period: BusinessReportQueryDto,
  ): Promise<CustomerStatisticsDto> {
    return this.customers.of(periodOf(period));
  }
}
