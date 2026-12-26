import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { adsStoppedEvent } from '#events/marketing.events.js';
import { Announcer } from '../services/announcer.js';
import { vndText } from '../shared/notice-email.js';
import type { IAdminNotice } from '../../notices/services/notices.service.js';

type Payload = z.infer<typeof adsStoppedEvent.schema>;

const OVERSPENT = 'Quảng cáo của Agent đã bị tạm dừng do vượt ngân sách';
const SUBJECTS: Readonly<Record<Payload['cause'], string>> = {
  ad_overspent: OVERSPENT,
  month_overspent: OVERSPENT,
  ad_paused: 'Quản trị viên đã tạm dừng một quảng cáo marketing',
  agent_ads_paused: 'Quản trị viên đã tạm dừng toàn bộ quảng cáo của Agent',
  campaign_ended: 'Quản trị viên đã kết thúc một chiến dịch marketing',
};

const messageOf = ({ cause, subject, adCount, spentVnd, limitVnd, byUserId }: Payload): string => {
  const spent = vndText(spentVnd ?? 0);
  const limit = vndText(limitVnd ?? 0);
  if (cause === 'ad_overspent') return `Quảng cáo ${subject} đã chi ${spent}, vượt tổng ngân sách ${limit}.`;
  if (cause === 'month_overspent')
    return `Chi tiêu quảng cáo tháng ${subject} là ${spent}, vượt hạn mức ${limit}; ${adCount} quảng cáo đã bị tạm dừng.`;
  const what = cause === 'campaign_ended' ? `Chiến dịch ${subject}: ` : subject === null ? '' : `${subject}: `;
  return `${what}${adCount} quảng cáo đã dừng.\nThực hiện bởi quản trị viên #${byUserId}.`;
};

@DomainEventHandler(adsStoppedEvent)
export class AnnounceAdsStoppedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { cause, subject } = payload;
    const isOverspent = cause === 'ad_overspent' || cause === 'month_overspent';
    const notice: IAdminNotice = {
      subject: SUBJECTS[cause],
      message: messageOf(payload),
      severity: isOverspent ? 'critical' : 'warning',
      // Overspending is found again every hour, and told once a day.
      dedupeKey: isOverspent ? `overspend:${cause}:${subject}` : `ads-stopped:${id}`,
    };
    await this.announcer.announce(id, 'adsStopped', () => Promise.resolve({ notice }));
  }
}
