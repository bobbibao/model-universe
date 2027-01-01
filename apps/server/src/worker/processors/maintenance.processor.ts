import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { OutboxInbox } from '@nestjs/outbox';
import { UnusedPicturesCleaner } from '../../modules/operations/admin-mcp/index.js';
import { AuditFacade } from '../../modules/operations/audit/index.js';
import { ApplicationChangesService } from '../../modules/operations/api-bridge/index.js';
import { ConnectionsFacade } from '../../modules/operations/connections/index.js';
import { ReconciliationFacade } from '../../modules/operations/reconciliation/index.js';
import { NotificationsFacade } from '../../modules/operations/notifications/index.js';
import { TradeInFacade } from '../../modules/partners/trade-in/index.js';
import { PostgresIdempotencyStore } from '#platform/idempotency/postgres-idempotency.store.js';
import { IdentityFacade } from '../../modules/customers/identity/index.js';
import { LoyaltyFacade } from '../../modules/customers/loyalty/index.js';
import { BackupWatchService } from '../backup-watch.service.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Longer than a failed event stays in its queue, so a replay from there is still recognised. */
const INBOX_RETENTION = '60d';

/** The housekeeping jobs, under the names in `SCHEDULES`. */
@Processor('maintenance', QUEUES.maintenance)
export class MaintenanceProcessor extends WatchedWorkerHost {
  constructor(
    private readonly idempotencyKeys: PostgresIdempotencyStore,
    private readonly inbox: OutboxInbox,
    private readonly identity: IdentityFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly tradeIn: TradeInFacade,
    private readonly audit: AuditFacade,
    private readonly reconciliation: ReconciliationFacade,
    private readonly notifications: NotificationsFacade,
    private readonly connections: ConnectionsFacade,
    private readonly applicationChanges: ApplicationChangesService,
    private readonly backups: BackupWatchService,
    private readonly pictures: UnusedPicturesCleaner,
  ) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'follow-pawn-due-dates') await this.tradeIn.followDueDates();
    else if (name === 'announce-expiring-vouchers') await this.loyalty.announceExpiringVouchers();
    else if (name === 'run-weekly-sale') await this.loyalty.runWeeklySale();
    else if (name === 'compare-records') await this.reconciliation.reportDifferences();
    else if (name === 'watch-backups') await this.backups.check();
    else if (name === 'prepare-audit-months') await this.audit.prepareMonths();
    else if (name === 'remove-unused-pictures') await this.pictures.removeUnused();
    else if (name === 'link-telegram-groups') await this.notifications.linkTelegramGroups();
    else if (name === 'prune-expired-records') {
      await this.idempotencyKeys.prune();
      await this.inbox.prune(INBOX_RETENTION);
      await this.identity.removeExpiredSessions();
      await this.connections.removeEndedRecords();
      await this.applicationChanges.removeEnded();
      await this.loyalty.creditMaturedOrders();
      await this.loyalty.renewStandingOffers();
      await this.loyalty.reconcilePromotions();
    } else throw new Error(`Unknown maintenance job ${name}.`);
  }
}
