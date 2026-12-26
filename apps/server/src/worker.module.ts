import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { FEATURE_MODULES } from './feature-modules.js';
import { ReadinessModule } from '#platform/health/readiness.module.js';
import { PlatformModule } from '#platform/platform.module.js';
import { QueueModule } from '#platform/queue/queue.module.js';
import { BackgroundWatchService } from './worker/background-watch.service.js';
import { JobWatchService } from './worker/job-watch.service.js';
import { ProblemsService } from './worker/problems.service.js';
import { BackupWatchService } from './worker/backup-watch.service.js';
import { EventsProcessor } from './worker/processors/events.processor.js';
import { FulfillmentProcessor } from './worker/processors/fulfillment.processor.js';
import { HealthServer } from './worker/health.server.js';
import { AssistantProcessor } from './worker/processors/assistant.processor.js';
import { CatalogProcessor } from './worker/processors/catalog.processor.js';
import { MaintenanceProcessor } from './worker/processors/maintenance.processor.js';
import { MarketingProcessor } from './worker/processors/marketing.processor.js';
import { NotificationsProcessor } from './worker/processors/notifications.processor.js';
import { PaymentsProcessor } from './worker/processors/payments.processor.js';
import { SchedulesService } from './worker/schedules.js';

/** The worker process: event delivery, queues and schedules. */
@Module({
  imports: [
    PlatformModule.register({ hasRelay: true }),
    EventEmitterModule.forRoot(),
    QueueModule,
    ReadinessModule,
    ...FEATURE_MODULES,
  ],
  providers: [
    BackgroundWatchService,
    BackupWatchService,
    JobWatchService,
    ProblemsService,
    EventsProcessor,
    FulfillmentProcessor,
    AssistantProcessor,
    CatalogProcessor,
    MaintenanceProcessor,
    MarketingProcessor,
    NotificationsProcessor,
    PaymentsProcessor,
    SchedulesService,
    HealthServer,
  ],
})
export class WorkerModule {}
