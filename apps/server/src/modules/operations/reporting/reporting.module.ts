import { Module } from '@nestjs/common';
import { AdminReportsController } from './controllers/admin-reports.controller.js';
import { CustomerStatisticsReport } from './reports/customer-statistics.report.js';
import { PlacedOrdersReport } from './reports/placed-orders.report.js';
import { ProductStatisticsReport } from './reports/product-statistics.report.js';
import { ReportingFacade } from './reporting.facade.js';
import { REPORT_RECORDS } from './interfaces/report-records.interface.js';
import { ReportsService } from './services/reports.service.js';
import { SnapshotReader } from './reports/snapshot.reader.js';
import { ReportRecords } from './repositories/report.records.js';

@Module({
  controllers: [AdminReportsController],
  providers: [
    { provide: REPORT_RECORDS, useClass: ReportRecords },
    CustomerStatisticsReport,
    PlacedOrdersReport,
    ProductStatisticsReport,
    ReportsService,
    SnapshotReader,
    ReportingFacade,
  ],
  exports: [ReportingFacade],
})
export class ReportingModule {}
