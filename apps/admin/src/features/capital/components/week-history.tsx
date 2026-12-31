import { formatDateTime, FormPageSection, Money } from '@mu/ui';
import { percentText } from '../../../lib/utils/percent';
import type { ProfitWeekDetail } from '../utils/capital';

const SOURCE_LABELS = { REPORT: 'theo sổ', MANUAL: 'số đã kiểm tra' } as const;

/** Every version of the result and every division that was taken back; nothing is overwritten. */
export const WeekHistory = ({ week: { results, allocations } }: { readonly week: ProfitWeekDetail }) => {
  const reversed = allocations.filter(({ isReversed }) => isReversed);
  if (results.length === 0) return null;
  return (
    <FormPageSection title="Lịch sử">
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {results.map(({ version, netProfitVnd, source, note, createdAt }) => (
          <li key={`result ${version}`} className="py-2">
            Chốt lần {version}, {SOURCE_LABELS[source]}: <Money amountVnd={netProfitVnd} size="sm" />
            <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
              {formatDateTime(createdAt)} · {note}
            </span>
          </li>
        ))}
        {reversed.map(({ id, eligibleVnd, reinvestBps, note, reversalNote, createdAt }) => (
          <li key={`allocation ${id}`} className="py-2">
            Đã hủy lần chia #{id}: <Money amountVnd={eligibleVnd} size="sm" />, giữ lại {percentText(reinvestBps)}
            <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
              {formatDateTime(createdAt)} · {note}
              {reversalNote ? ` · lý do hủy: ${reversalNote}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};
