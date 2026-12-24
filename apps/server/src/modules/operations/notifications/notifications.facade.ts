import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DeliveriesService } from './deliveries.service.js';
import { incidentAlert, type ReportedIncident } from './incident-message.js';
import { type IAdminNotice, NoticesService, type NoticeOutcome } from './notices.service.js';
import { RemindersService } from './reminders.service.js';
import { TelegramGroupsService } from './telegram-groups.service.js';

/** What the agent gateway and the worker may ask of notifications. The others publish events, which are followed here. */
@Injectable()
export class NotificationsFacade {
  constructor(
    private readonly notices: NoticesService,
    private readonly deliveries: DeliveriesService,
    private readonly groups: TelegramGroupsService,
    private readonly reminders: RemindersService,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** Tells every admin, in the transaction of what happened. */
  noticeAdmins(notice: IAdminNotice, transaction: ITransaction): Promise<NoticeOutcome> {
    return this.notices.noticeAdmins(notice, transaction);
  }

  /** Without the event, for a problem of the way events take. The event that comes later finds it told already. */
  tellIncident(incident: ReportedIncident): Promise<void> {
    return this.unitOfWork.run((transaction) => this.notices.alertAdmins(incidentAlert(incident), transaction));
  }

  /** The job every few seconds. */
  sendDue(): Promise<void> {
    return this.deliveries.sendDue();
  }

  /** The minute job: orders the shop forgot to confirm. */
  remind(): Promise<void> {
    return this.reminders.remind();
  }

  /** The minute job; only one may run at a time, because Telegram tells each command once. */
  linkTelegramGroups(): Promise<void> {
    return this.groups.link();
  }
}
