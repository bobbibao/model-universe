import { Button, formatDateTime, formatVnd, FormPageSection, useToast } from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, DateTimeField, SelectField, TextField } from '../../../components/forms/fields';
import { instantOf } from '../../../lib/dates/shop-clock';
import { useWrite } from '../../../hooks/use-write';
import { awaitsUpfront, hasOpenCancelRequest, type Order } from '../utils/order';
import { confirmVisit, handOver, reportMissedVisit } from '../utils/order-writes';
import { REFERENCE_HINT, referenceError } from './verified-money-form';
import { type IVisit, proposalOf, VISIT_STATUS_LABELS, visitOf, wishText } from '../utils/visit';

const ADDRESS_MIN = 4;
const ADDRESS_MAX = 500;
const REASON_MAX = 1000;
const NOTE_MAX = 500;
const CODE = /^\d{6}$/;

interface IVisitFormProps {
  readonly order: Order;
  readonly visit: IVisit;
  readonly onChanged: () => Promise<void>;
}

interface IPartProps {
  readonly title: string;
  readonly isNext?: boolean;
  readonly children: ReactNode;
}

/** One thing to do; the one that comes next is open. */
const Part = ({ title, isNext = false, children }: IPartProps) => (
  <details className="border-t border-ivory-line text-sm dark:border-strokedark" open={isNext}>
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">{title}</summary>
    <div className="pb-4">{children}</div>
  </details>
);

const AppointmentForm = ({ order, visit, onChanged }: IVisitFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const proposal = proposalOf(visit);
  const [address, setAddress] = useState(proposal.address);
  const [at, setAt] = useState(proposal.at);
  const [isChecked, setIsChecked] = useState(false);
  const errors = {
    address: address.trim().length < ADDRESS_MIN ? 'Nhập địa điểm hẹn.' : undefined,
    at: at ? undefined : 'Chọn ngày và giờ hẹn.',
  };
  const shown = isChecked ? errors : undefined;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (errors.address || errors.at) return;
    await write(async () => {
      await confirmVisit(order.id, { address: address.trim(), at: instantOf(at) });
      await onChanged();
      notify({ tone: 'success', title: 'Đã xác nhận lịch hẹn và báo khách.' });
    });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        label="Địa điểm"
        isRequired
        className="sm:col-span-2"
        maxLength={ADDRESS_MAX}
        value={address}
        error={shown?.address}
        onValueChange={setAddress}
      />
      <DateTimeField label="Thời gian hẹn" isRequired value={at} error={shown?.at} onValueChange={setAt} />
      {problem ? (
        <div className="sm:col-span-2">
          <Alert>{problem}</Alert>
        </div>
      ) : null}
      <Button type="submit" className="sm:col-span-2" isLoading={isBusy}>
        Xác nhận lịch hẹn và báo khách
      </Button>
    </form>
  );
};

const METHODS = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'transfer', label: 'Chuyển khoản' },
] as const;

const HandoverForm = ({ order, onChanged }: IVisitFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [code, setCode] = useState('');
  const [hasCheckedItems, setHasCheckedItems] = useState(false);
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
  const [reference, setReference] = useState('');
  const [isMoneyVerified, setIsMoneyVerified] = useState(false);
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const balanceVnd = order.outstandingVnd;
  const isPaidNow = balanceVnd > 0;
  const isTransfer = isPaidNow && method === 'transfer';
  const errors = {
    code: CODE.test(code) ? undefined : 'Nhập 6 số khách đọc.',
    reference: isTransfer ? referenceError(reference) : undefined,
  };
  const shown = isChecked ? errors : undefined;

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (errors.code || errors.reference || !hasCheckedItems || (isPaidNow && !isMoneyVerified)) return;
    await write(async () => {
      await handOver(order.id, {
        handoverCode: code,
        itemsChecked: true,
        note: note.trim() || null,
        ...(isPaidNow && {
          amountVnd: balanceVnd,
          moneyVerified: true,
          paymentMethod: method,
          externalReference: isTransfer ? reference.trim() : null,
        }),
      });
      await onChanged();
      notify({ tone: 'success', title: 'Đã bàn giao. Đơn chuyển sang Đã giao.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        label="Mã nhận hàng của khách"
        hint="6 số trong đơn của khách. Khách chỉ đọc sau khi đã kiểm tra hàng."
        isRequired
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={code}
        error={shown?.code}
        onValueChange={setCode}
      />
      <ConfirmField
        label="Khách đã kiểm tra đúng sản phẩm, số lượng và tình trạng."
        isChecked={hasCheckedItems}
        hasError={isChecked && !hasCheckedItems}
        onChange={setHasCheckedItems}
      />
      {isPaidNow ? (
        <>
          <p>
            Còn phải thu: <strong className="tabular-nums">{formatVnd(balanceVnd)}</strong>
          </p>
          <SelectField
            label="Hình thức thu"
            options={METHODS}
            value={method}
            onValueChange={(next) => {
              setMethod(next || 'cash');
            }}
          />
          {isTransfer ? (
            <TextField
              label="Mã giao dịch ngân hàng"
              hint={REFERENCE_HINT}
              isRequired
              autoComplete="off"
              value={reference}
              error={shown?.reference}
              onValueChange={setReference}
            />
          ) : null}
          <ConfirmField
            label={`Tôi đã nhận đủ ${formatVnd(balanceVnd)}.`}
            isChecked={isMoneyVerified}
            hasError={isChecked && !isMoneyVerified}
            onChange={setIsMoneyVerified}
          />
        </>
      ) : null}
      <TextField label="Ghi chú bàn giao" maxLength={NOTE_MAX} value={note} onValueChange={setNote} />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Hoàn tất bàn giao
      </Button>
    </form>
  );
};

const MissedForm = ({ order, onChanged }: IVisitFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!reason.trim()) return;
    await write(async () => {
      await reportMissedVisit(order.id, reason.trim());
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi nhận buổi hẹn chưa diễn ra.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        label="Lý do"
        isRequired
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked && !reason.trim() ? 'Ghi lý do.' : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" variant="secondary" isLoading={isBusy}>
        Ghi nhận chưa diễn ra
      </Button>
    </form>
  );
};

interface IVisitSectionProps {
  readonly order: Order;
  readonly onChanged: () => Promise<void>;
}

/** An order the customer collects: the appointment, and the goods for the code and the rest of the money. */
export const VisitSection = ({ order, onChanged }: IVisitSectionProps) => {
  const visit = visitOf(order);
  if (!visit) return null;
  const { status, requested, changeRequest, confirmedAddress, confirmedAt, history } = visit;
  const isOpen = order.status === 'PROCESSING' && status !== 'COMPLETED';
  const isAgreed = status === 'APPOINTMENT_CONFIRMED';
  const isUpfrontMissing = awaitsUpfront(order);
  const forms = { order, visit, onChanged };

  return (
    <FormPageSection
      title="Khách nhận tại cửa hàng"
      description={order.status === 'CANCELLED' ? 'Lịch hẹn đã hủy cùng đơn.' : VISIT_STATUS_LABELS[status]}
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted dark:text-bodydark">Khách chọn</dt>
          <dd className="font-medium">{wishText(requested)}</dd>
        </div>
        {changeRequest ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Khách đề nghị đổi sang</dt>
            <dd className="font-medium text-danger">{wishText(changeRequest)}</dd>
          </div>
        ) : null}
        {confirmedAt ? (
          <div>
            <dt className="text-muted dark:text-bodydark">Đã hẹn</dt>
            <dd className="font-medium">
              {formatDateTime(confirmedAt)}
              <span className="block font-normal">{confirmedAddress}</span>
            </dd>
          </div>
        ) : null}
      </dl>
      {isOpen && isUpfrontMissing ? (
        <Alert tone="info">Chưa nhận đủ khoản trả trước nên chưa hẹn hoặc bàn giao được.</Alert>
      ) : null}
      {isOpen && !isUpfrontMissing && !hasOpenCancelRequest(order) ? (
        <div key={`${status} ${confirmedAt} ${changeRequest?.date}`}>
          {isAgreed ? (
            <Part title="Bàn giao" isNext>
              <HandoverForm {...forms} />
            </Part>
          ) : null}
          <Part title={isAgreed ? 'Đổi lịch hẹn' : 'Xác nhận lịch hẹn'} isNext={!isAgreed}>
            <AppointmentForm {...forms} />
          </Part>
          {status === 'NOT_HELD' ? null : (
            <Part title="Buổi hẹn chưa diễn ra">
              <MissedForm {...forms} />
            </Part>
          )}
        </div>
      ) : null}
      {history.length > 0 ? (
        <ul className="space-y-1 border-t border-ivory-line pt-3 text-sm text-muted dark:border-strokedark dark:text-bodydark">
          {history.map(({ at, label }) => (
            <li key={`${at} ${label}`}>
              {formatDateTime(at)} · {label}
            </li>
          ))}
        </ul>
      ) : null}
    </FormPageSection>
  );
};
