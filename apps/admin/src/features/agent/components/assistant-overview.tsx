import type { operations } from '@mu/api-client';
import { FormPageSection, Select, StatCard } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';

type Overview = operations['AdminAssistantController_getOverview_v1']['responses'][200]['content']['application/json'];
type Tier = Overview['tiers'][number]['tier'];

const PERIODS = [1, 7, 30, 90] as const;
const DEFAULT_DAYS = 7;

export const loadOverview = async (search: URLSearchParams): Promise<Overview> => {
  const days = PERIODS.find((known) => known === Number(search.get('days'))) ?? DEFAULT_DAYS;
  return bodyOf(await shopApi.GET('/api/v1/admin/agent/assistant/overview', { params: { query: { days } } }));
};

const TIERS: Readonly<Record<Tier, { readonly label: string; readonly note: string }>> = {
  code: { label: 'Chương trình', note: 'Lời chào, trạng thái đơn, giỏ hàng. Không tốn tiền mô hình.' },
  reflex: { label: 'Câu trả lời học được', note: 'Không tốn tiền mô hình trả lời.' },
  shared: { label: 'Câu hỏi vừa có khách khác hỏi', note: 'Dùng lại câu trả lời trong 5 phút.' },
  decision: { label: 'Mô hình phân loại', note: 'Hiểu ngay ý khách, chương trình trả lời.' },
  fast: { label: 'Mô hình nhỏ', note: 'Tra cứu, câu trả lời ngắn, giỏ hàng.' },
  large: { label: 'Mô hình lớn', note: 'Tư vấn, so sánh nhiều bước.' },
  failed: { label: 'Không trả lời được', note: 'Lỗi hoặc quá lâu.' },
};
const TIER_ORDER = Object.keys(TIERS) as Tier[];

const seconds = (milliseconds: number): string =>
  `${(milliseconds / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây`;
const percentText = (part: number, whole: number): string =>
  `${((part / whole) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
const speedCard = (label: string, speed: Overview['totalMs']) => (
  <StatCard
    label={label}
    value={speed ? seconds(speed.median) : '—'}
    detail={speed ? `95% câu trong ${seconds(speed.p95)}` : 'Chưa có câu trả lời'}
  />
);

interface IAssistantOverviewProps {
  readonly overview: Overview;
  readonly onDaysChange: (days: number | null) => void;
}

/** Cost, speed and who answered. */
export const AssistantOverview = ({ overview, onDaysChange }: IAssistantOverviewProps) => {
  const {
    days,
    tiers,
    handoffCount,
    correctedCount,
    shortenedCount,
    firstWordMs,
    totalMs,
    spentTodayVnd,
    spentThisMonthVnd,
  } = overview;
  const countOf = (tier: Tier): number => tiers.find((found) => found.tier === tier)?.count ?? 0;
  const total = tiers.reduce((sum, { count }) => sum + count, 0);
  return (
    <section aria-label="Trợ lý đã làm gì" className="flex flex-col gap-4">
      <Select
        aria-label="Khoảng thời gian"
        className="self-start sm:w-44"
        value={String(days)}
        options={PERIODS.map((period) => ({
          value: String(period),
          label: period === 1 ? '24 giờ qua' : `${period} ngày qua`,
        }))}
        onValueChange={(value) => {
          onDaysChange(Number(value) === DEFAULT_DAYS ? null : Number(value));
        }}
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard label="Chi phí hôm nay" amountVnd={spentTodayVnd} />
        <StatCard label="Chi phí tháng này" amountVnd={spentThisMonthVnd} />
        <StatCard
          label="Khách muốn gặp nhân viên"
          value={handoffCount.toLocaleString('vi-VN')}
          detail={`Trong ${total.toLocaleString('vi-VN')} câu hỏi`}
        />
        {speedCard('Thấy chữ đầu tiên sau', firstWordMs)}
        {speedCard('Trả lời xong sau', totalMs)}
        <StatCard
          label="Câu nêu sai số"
          value={(correctedCount + shortenedCount).toLocaleString('vi-VN')}
          detail={`${correctedCount} viết lại, ${shortenedCount} bỏ câu sai`}
        />
      </div>
      <FormPageSection title="Ai trả lời">
        {total === 0 ? (
          <p className="text-sm">Chưa có câu hỏi nào trong kỳ.</p>
        ) : (
          <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
            {TIER_ORDER.map((tier) => (
              <li key={tier} className="flex justify-between gap-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{TIERS[tier].label}</span>
                  <span className="block text-xs text-muted dark:text-bodydark">{TIERS[tier].note}</span>
                </span>
                <span className="shrink-0 text-right">
                  {countOf(tier).toLocaleString('vi-VN')} ({percentText(countOf(tier), total)})
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted dark:text-bodydark">Chi phí gồm cả việc ghi nhớ sở thích của khách.</p>
      </FormPageSection>
    </section>
  );
};
