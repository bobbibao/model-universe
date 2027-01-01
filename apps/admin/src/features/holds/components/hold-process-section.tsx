import { wishText } from '../../orders/utils/visit';
import { Button, FormPageSection, useToast } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { completeValues, WholeFields } from '../../../components/forms/whole-fields';
import { useWrite } from '../../../hooks/use-write';
import { orderCode, orderPath } from '../../orders/utils/order';
import { type Hold, isExtendable, isOpen } from '../utils/hold';
import { cancelHold, confirmDelivery, extendHold } from '../utils/hold-writes';
import { ReasonForm } from './reason-form';

const DAYS_FIELD = [{ key: 'days', label: 'Số ngày thêm', min: 1, max: 365 }] as const;

interface IWorkProps {
  readonly hold: Hold;
  readonly onChanged: () => Promise<void>;
}

interface IFoldedProps {
  readonly title: string;
  readonly isOpenAtFirst?: boolean;
  readonly children: ReactNode;
}

export const Folded = ({ title, isOpenAtFirst = false, children }: IFoldedProps) => (
  <details className="border-t border-ivory-line text-sm dark:border-strokedark" open={isOpenAtFirst}>
    <summary className="min-h-11 cursor-pointer py-3 font-semibold">{title}</summary>
    <div className="pb-2">{children}</div>
  </details>
);

const DeliveryStep = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const confirm = async (): Promise<void> => {
    await write(async () => {
      await confirmDelivery(hold.id);
      await onChanged();
      notify({ tone: 'success', title: 'Đã xác nhận xuất hàng và tạo đơn.' });
    });
  };

  return (
    <div className="space-y-3 text-sm">
      <p>
        Khách muốn {hold.deliveryMethod === 'pickup' ? 'đến cửa hàng nhận' : 'giao tận nơi'}. Khi xác nhận, máy tạo đơn
        hàng và chuyển tiền đã trả sang đơn đó.
        {hold.recipient?.meeting
          ? ` Khách hẹn ${wishText(hold.recipient.meeting)}; bạn xác nhận giờ hẹn và bàn giao ngay trên đơn.`
          : ''}
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      <Button className="w-full" isLoading={isBusy} onClick={() => void confirm()}>
        Xác nhận xuất hàng, tạo đơn
      </Button>
    </div>
  );
};

const ExtendForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [values, setValues] = useState<{ readonly days: number | null }>({ days: null });

  const extend = async (reason: string): Promise<boolean> => {
    const complete = completeValues(DAYS_FIELD, values);
    if (!complete) return false;
    const { isDone } = await write(async () => {
      const body = { days: complete.days, reason };
      await extendHold(hold.id, body, headersFor(body));
      await onChanged();
      setValues({ days: null });
      notify({ tone: 'success', title: 'Đã gia hạn giữ hàng.' });
    });
    return isDone;
  };

  return (
    <ReasonForm submitLabel="Gia hạn" isBusy={isBusy} problem={problem} onSubmit={extend}>
      {(isChecked) => (
        <WholeFields
          fields={DAYS_FIELD}
          values={values}
          isChecked={isChecked}
          onChange={(key, value) => {
            setValues({ [key]: value });
          }}
        />
      )}
    </ReasonForm>
  );
};

const CancelForm = ({ hold, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();

  const cancel = async (reason: string): Promise<boolean> => {
    const { isDone } = await write(async () => {
      await cancelHold(hold.id, reason);
      await onChanged();
      notify({ tone: 'success', title: 'Đã hủy giữ hàng.' });
    });
    return isDone;
  };

  return (
    <div className="space-y-3">
      <p>Hàng quay lại kho bán. Tiền khách đã trả không tự hoàn: lập yêu cầu hoàn tiền sau khi hủy.</p>
      <ReasonForm submitLabel="Hủy giữ hàng" isDangerous isBusy={isBusy} problem={problem} onSubmit={cancel} />
    </div>
  );
};

interface IHoldProcessSectionProps extends IWorkProps {
  readonly canManage: boolean;
}

/** What can be done with the goods now. */
export const HoldProcessSection = ({ canManage, hold, onChanged }: IHoldProcessSectionProps) => {
  const section = useRef<HTMLElement>(null);
  const { status, orderId } = hold;
  const isChangeable = canManage && isOpen(hold);

  const handleChanged = async (): Promise<void> => {
    await onChanged();
    focusWhenLost(section);
  };

  const work = { hold, onChanged: handleChanged };

  return (
    <FormPageSection ref={section} title="Xử lý">
      {orderId !== null ? (
        <p className="text-sm">
          Đã chuyển thành đơn{' '}
          <Link to={orderPath(orderId)} className="font-medium underline">
            {orderCode(orderId)}
          </Link>
          . Việc giao, hủy và hoàn tiền làm ở đơn đó.
        </p>
      ) : null}
      {status === 'cancel_requested' ? (
        <Alert tone="warning">Khách xin hủy. Hủy giữ hàng, rồi quyết định khoản tiền đã trả.</Alert>
      ) : null}
      {canManage && status === 'delivery_requested' ? <DeliveryStep {...work} /> : null}
      {canManage && isExtendable(hold) ? (
        <Folded title="Gia hạn">
          <ExtendForm {...work} />
        </Folded>
      ) : null}
      {isChangeable ? (
        <Folded title="Hủy giữ hàng" isOpenAtFirst={status === 'cancel_requested'}>
          <CancelForm {...work} />
        </Folded>
      ) : null}
      {!isChangeable && orderId === null ? (
        <p className="text-sm text-muted dark:text-bodydark">
          {isOpen(hold) ? 'Chỉ quản trị viên được đổi lượt giữ hàng này.' : 'Lượt giữ hàng này đã kết thúc.'}
        </p>
      ) : null}
    </FormPageSection>
  );
};
