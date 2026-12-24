import { Module } from '@nestjs/common';
import { AdminReportsController } from './admin-reports.controller.js';
import { REPORT_RECORDS } from './report-records.interface.js';
import { ReportsService } from './reports.service.js';
import { SequelizeReportRecords } from './sequelize-report.records.js';

@Module({
  controllers: [AdminReportsController],
  providers: [{ provide: REPORT_RECORDS, useClass: SequelizeReportRecords }, ReportsService],
})
export class ReportingModule {}
