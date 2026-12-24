import { Module } from '@nestjs/common';
import { AdminReportsController } from './admin-reports.controller.js';
import { CustomerStatisticsReport } from './customer-statistics.report.js';
import { PlacedOrdersReport } from './placed-orders.report.js';
import { ProductStatisticsReport } from './product-statistics.report.js';
import { REPORT_RECORDS } from './report-records.interface.js';
import { ReportsService } from './reports.service.js';
import { SnapshotReader } from './snapshot.reader.js';
import { SequelizeReportRecords } from './sequelize-report.records.js';

@Module({
  controllers: [AdminReportsController],
  providers: [
    { provide: REPORT_RECORDS, useClass: SequelizeReportRecords },
    CustomerStatisticsReport,
    PlacedOrdersReport,
    ProductStatisticsReport,
    ReportsService,
    SnapshotReader,
  ],
})
export class ReportingModule {}
