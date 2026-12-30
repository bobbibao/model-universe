import { FormPageSection, Money } from '@mu/ui';
import { percentText } from '../../../lib/utils/percent';
import { FULL_SHARE_BPS } from '@mu/domain';
import { PAYMENT_LABELS } from '../../finance/utils/cost';
import { dayText } from '../../reports/utils/report';
import type { Allocation, Payout } from '../utils/capital';
import { reverseAllocation, reversePayout } from '../utils/capital-writes';
import { PayoutForm } from './payout-form';
import { ReasonForm } from './reason-form';

interface IAllocationSectionProps {
  readonly allocation: Allocation;
  readonly onSaved: () => Promise<void>;
}

const PayoutLine = ({
  payout: { id, amountVnd, paidOn, paymentMethod, fundAfterVnd, note, reversesId, isReversed },
  allocationId,
  onSaved,
}: {
  readonly payout: Payout;
  readonly allocationId: number;
  readonly onSaved: () => Promise<void>;
}) => (
  <li className="flex flex-wrap items-start justify-between gap-2 py-2">
    <span>
      <Money amountVnd={amountVnd} size="sm" /> · {dayText(paidOn)} · {PAYMENT_LABELS[paymentMethod]}
      <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
        #{id}
        {reversesId ? ` · đảo #${reversesId}` : isReversed ? ' · đã đảo' : ''} · {note}
        {fundAfterVnd === null ? null : (
          <>
            {' '}
            · cửa hàng còn <Money amountVnd={fundAfterVnd} size="sm" />
          </>
        )}
      </span>
    </span>
    {reversesId === null && !isReversed ? (
      <ReasonForm
        label="Đảo khoản rút"
        ariaLabel={`Đảo khoản rút #${id}`}
        done={`Đã đảo khoản rút #${id}.`}
        reverse={(body, key) => reversePayout({ allocationId, payoutId: id }, body, key)}
        onSaved={onSaved}
      />
    ) : null}
  </li>
);

/** How a profit was divided and what the owner took of it. */
export const AllocationSection = ({ allocation, onSaved }: IAllocationSectionProps) => {
  const { id, eligibleVnd, lossOffsetVnd, reinvestBps, reinvestVnd, withdrawVnd, paidVnd, pendingVnd, payouts, note } =
    allocation;
  const rows = [
    ...(lossOffsetVnd > 0 ? [{ label: 'Đã bù lỗ', amountVnd: lossOffsetVnd }] : []),
    { label: 'Được chia', amountVnd: eligibleVnd },
    { label: `Giữ lại kinh doanh (${percentText(reinvestBps)})`, amountVnd: reinvestVnd },
    { label: `Chia cho chủ (${percentText(FULL_SHARE_BPS - reinvestBps)})`, amountVnd: withdrawVnd },
    { label: 'Đã trả', amountVnd: paidVnd },
    { label: 'Chờ trả', amountVnd: pendingVnd },
  ];
  return (
    <>
      <FormPageSection title="Đã chia lợi nhuận" description={note}>
        <dl className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
          {rows.map(({ label, amountVnd }) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt>{label}</dt>
              <dd>
                <Money amountVnd={amountVnd} size="sm" />
              </dd>
            </div>
          ))}
        </dl>
        {paidVnd === 0 ? (
          <ReasonForm
            label="Hủy lần chia này"
            done="Đã hủy lần chia. Bạn có thể chốt lại hoặc chia lại."
            hint="Lần chia cũ vẫn nằm trong lịch sử."
            reverse={(body, key) => reverseAllocation(id, body, key)}
            onSaved={onSaved}
          />
        ) : null}
      </FormPageSection>
      <FormPageSection
        title="Rút lợi nhuận"
        description="Chỉ ghi vào sổ, hệ thống không chuyển tiền. Khoản này không phải chi phí của cửa hàng."
      >
        {payouts.length > 0 ? (
          <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
            {payouts.map((payout) => (
              <PayoutLine key={payout.id} payout={payout} allocationId={id} onSaved={onSaved} />
            ))}
          </ul>
        ) : null}
        {pendingVnd > 0 ? (
          <PayoutForm key={pendingVnd} allocation={allocation} onSaved={onSaved} />
        ) : (
          <p className="text-sm">Phần của chủ ở tuần này đã trả hết.</p>
        )}
      </FormPageSection>
    </>
  );
};
