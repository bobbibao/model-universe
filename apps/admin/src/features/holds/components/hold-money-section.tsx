import { formatDateTime, formatVnd, FormPageSection, Icon, Money, StatusBadge, useToast } from '@mu/ui';
import { useWrite } from '../../../hooks/use-write';
import type { MoneyRecord } from '../../orders/utils/order-writes';
import { VerifiedMoneyForm } from '../../orders/components/verified-money-form';
import { REFUND_STATUSES } from '../../refunds/utils/refund';
import { type Hold, type HoldMoney, isPayable, PAYMENT_LABELS } from '../utils/hold';
import { Folded } from './hold-process-section';
import { recordReversal, recordTransfer } from '../utils/hold-writes';

interface IWorkProps {
  readonly hold: Hold;
  readonly onChanged: () => Promise<void>;
}

const TransferForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const { id, remainingVnd, paidVnd, minimumInitialVnd } = hold;

  const record = async (money: MoneyRecord, bankEvidenceReference: string): Promise<void> => {
    await write(async () => {
      const body = { ...money, bankEvidenceReference };
      await recordTransfer(id, body, headersFor(body));
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi nhận khoản tiền.' });
    });
  };

  return (
    <VerifiedMoneyForm
      key={paidVnd}
      amountVnd={paidVnd === 0 ? minimumInitialVnd : remainingVnd}
      amountHint={
        paidVnd < minimumInitialVnd
          ? `Hàng được giữ khi khách trả từ ${formatVnd(minimumInitialVnd)}. Tối đa ${formatVnd(remainingVnd)}.`
          : `Tối đa ${formatVnd(remainingVnd)}.`
      }
      referenceLabel="Mã giao dịch ngân hàng"
      evidenceLabel="Chứng từ ngân hàng"
      submitLabel="Xác nhận đã nhận tiền"
      isBusy={isBusy}
      problem={problem}
      onSubmit={(money, evidence) => void record(money, evidence)}
    />
  );
};

const ReversalForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();

  const record = async (body: MoneyRecord): Promise<void> => {
    await write(async () => {
      await recordReversal(hold.id, body, headersFor(body));
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi nhận khoản tiền bị lấy lại.' });
    });
  };

  return (
    <div className="space-y-3">
      <p>
        Dùng khi ngân hàng đã trừ lại tiền của cửa hàng.
        {hold.orderId === null ? ' Lượt giữ hàng bị hủy và hàng quay lại kho bán.' : null}
      </p>
      <VerifiedMoneyForm
        key={hold.paidVnd}
        amountVnd={hold.paidVnd}
        amountHint={`Tối đa ${formatVnd(hold.paidVnd)}.`}
        amountLabel="Số tiền bị lấy lại"
        referenceLabel="Mã giao dịch lấy lại tiền"
        confirmLabel="Tôi đã thấy khoản trừ này trên sao kê của cửa hàng."
        submitLabel="Ghi nhận tiền bị lấy lại"
        isBusy={isBusy}
        problem={problem}
        onSubmit={(money) => void record(money)}
      />
    </div>
  );
};

const History = ({ payments, evidence, refunds }: Pick<HoldMoney, 'payments' | 'evidence' | 'refunds'>) => (
  <>
    <ul className="divide-y divide-ivory-line text-sm empty:hidden dark:divide-strokedark">
      {payments.map(({ id, kind, amountVnd, externalReference, reason, createdAt }) => (
        <li key={id} className="space-y-0.5 py-3 first:pt-0 last:pb-0">
          <p className="font-medium">
            {PAYMENT_LABELS[kind]} · <Money amountVnd={amountVnd} size="sm" />
          </p>
          <p className="wrap-anywhere text-muted dark:text-bodydark">
            {formatDateTime(createdAt)} · {externalReference}
          </p>
          <p className="wrap-anywhere text-muted dark:text-bodydark">{reason}</p>
        </li>
      ))}
    </ul>
    <ul className="flex flex-wrap gap-2 empty:hidden" aria-label="Chứng từ khách gửi">
      {evidence.map(({ id, originalName }) => (
        <li key={id} className="max-w-full">
          <a
            href={`/api/v1/files/${id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-line-strong px-3 text-sm hover:bg-fill dark:border-form-strokedark dark:hover:bg-meta-4"
          >
            <span className="min-w-0 truncate">{originalName}</span>
            <Icon name="external-link" size={14} className="shrink-0" />
          </a>
        </li>
      ))}
    </ul>
    <ul className="space-y-2 text-sm empty:hidden" aria-label="Yêu cầu hoàn tiền">
      {refunds.map(({ id, status, amountVnd, createdAt }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Hoàn <Money amountVnd={amountVnd} size="sm" /> · {formatDateTime(createdAt)}
          </span>
          <StatusBadge status={REFUND_STATUSES[status].look} label={REFUND_STATUSES[status].label} />
        </li>
      ))}
    </ul>
  </>
);

interface IHoldMoneySectionProps extends IWorkProps {
  readonly money: HoldMoney;
  /** Only an admin trusted with money writes any down. */
  readonly canRecord: boolean;
}

export const HoldMoneySection = ({ money, canRecord, ...work }: IHoldMoneySectionProps) => {
  const { hold } = work;
  const facts = [
    ['Tổng tiền', hold.totalVnd],
    ['Đã trả', hold.paidVnd],
    ['Còn lại', hold.remainingVnd],
    ['Tiền vào chưa khớp', money.unallocatedVnd],
    ['Đã hoàn', money.refundedVnd],
    ['Cửa hàng giữ lại', money.forfeitedVnd],
    ['Tiền cọc chưa xử lý', money.unresolvedDepositVnd],
  ] as const;

  return (
    <FormPageSection title="Tiền">
      <dl className="space-y-2 text-sm">
        {facts
          .filter(([label, amountVnd]) => label === 'Tổng tiền' || amountVnd > 0)
          .map(([label, amountVnd]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="text-right font-medium">
                <Money amountVnd={amountVnd} size="sm" />
              </dd>
            </div>
          ))}
      </dl>
      <History {...money} />
      {canRecord && isPayable(hold) ? (
        <Folded title="Ghi nhận tiền khách chuyển">
          <TransferForm {...work} />
        </Folded>
      ) : null}
      {canRecord && hold.paidVnd > 0 ? (
        <Folded title="Ngân hàng lấy lại tiền">
          <ReversalForm {...work} />
        </Folded>
      ) : null}
    </FormPageSection>
  );
};
