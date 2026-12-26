import { Inject, Injectable } from '@nestjs/common';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  type IAdminNotice,
  type IAlert,
  type ICustomerNotice,
  NoticesService,
} from '../../notices/services/notices.service.js';

interface IAnnouncement {
  readonly customer?: ICustomerNotice | null;
  readonly alert?: IAlert | null;
  readonly notice?: IAdminNotice;
}

/** Saves what one event has to tell, all of it or nothing, once. */
@Injectable()
export class Announcer {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly notices: NoticesService,
  ) {}

  announce(eventId: string, handlerName: string, compose: () => Promise<IAnnouncement>): Promise<void> {
    return this.inbox.once(eventId, `notifications.${handlerName}`, async () => {
      const { customer, alert, notice } = await compose();
      await this.unitOfWork.run(async (transaction) => {
        if (customer) await this.notices.notifyCustomer(customer, transaction);
        if (alert) await this.notices.alertAdmins(alert, transaction);
        if (notice) await this.notices.noticeAdmins(notice, transaction);
      });
    });
  }
}
