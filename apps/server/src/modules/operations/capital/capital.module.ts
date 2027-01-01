import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FinanceModule } from '../finance/index.js';
import { ReportingModule } from '../reporting/index.js';
import { AdminCapitalController } from './controllers/admin-capital.controller.js';
import { AdminProfitController } from './controllers/admin-profit.controller.js';
import { CapitalEntryModel } from './models/capital-entry.model.js';
import { ProfitAllocationModel } from './models/profit-allocation.model.js';
import { ProfitPayoutModel } from './models/profit-payout.model.js';
import { WeeklyProfitModel } from './models/weekly-profit.model.js';
import { CapitalLock } from './services/capital.lock.js';
import { CapitalService } from './services/capital.service.js';
import { ProfitAllocationsService } from './services/profit-allocations.service.js';
import { ProfitWeeksService } from './services/profit-weeks.service.js';
import { ProfitBook } from './services/profit.book.js';
import { SummaryService } from './services/summary.service.js';

/** The money of the owner: what they put in and take back, what each week earned, and what they do with it. */
@Module({
  imports: [
    FinanceModule,
    ReportingModule,
    SequelizeModule.forFeature([CapitalEntryModel, WeeklyProfitModel, ProfitAllocationModel, ProfitPayoutModel]),
  ],
  controllers: [AdminCapitalController, AdminProfitController],
  providers: [CapitalLock, CapitalService, ProfitBook, ProfitWeeksService, ProfitAllocationsService, SummaryService],
})
export class CapitalModule {}
