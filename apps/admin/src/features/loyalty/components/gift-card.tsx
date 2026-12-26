import { Button, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { type LoyaltyQueue, REASON_MAX } from '../utils/loyalty';

type Gift = LoyaltyQueue['gifts'][number];

interface IGiftCardProps {
  readonly gift: Gift;
  readonly memberName: string;
  readonly onChanged: () => Promise<void>;
}

const FulfillForm = ({ gift, onChanged }: Pick<IGiftCardProps, 'gift' | 'onChanged'>) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [reference, setReference] = useState('');
  const [isHandedOver, setIsHandedOver] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const fulfillmentReference = reference.trim();

  const fulfill = async (): Promise<void> => {
    setIsChecked(true);
    if (!fulfillmentReference || !isHandedOver) return;
    await write(async () => {
      bodyOf(
        await shopApi.POST('/api/v1/admin/loyalty/gifts/{redemptionId}/fulfill', {
          params: { path: { redemptionId: gift.id } },
          body: { fulfillmentReference, handoverVerified: true },
        }),
      );
      await onChanged();
      notify({ tone: 'success', title: 'Đã ghi nhận giao quà.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void fulfill();
      }}
    >
      <TextField
        label="Mã bàn giao hoặc mã vận đơn"
        isRequired
        autoComplete="off"
        maxLength={REASON_MAX}
        value={reference}
        error={isChecked && !fulfillmentReference ? 'Ghi mã bàn giao hoặc mã vận đơn.' : undefined}
        onValueChange={setReference}
      />
      <ConfirmField
        label="Tôi đã bàn giao hoặc gửi quà đi."
        isChecked={isHandedOver}
        hasError={isChecked && !isHandedOver}
        onChange={setIsHandedOver}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" size="sm" className="self-start" isLoading={isBusy}>
        Ghi nhận giao quà
      </Button>
    </form>
  );
};

/** A gift a member took for points; it can leave once the member said where to. */
export const GiftCard = ({ gift, memberName, onChanged }: IGiftCardProps) => {
  const { rewardSnapshot, shipping, pointsCost } = gift;
  const name = typeof rewardSnapshot.name === 'string' ? rewardSnapshot.name : 'Quà tặng';
  return (
    <li className="flex flex-col gap-3 py-4 text-sm first:pt-0 last:pb-0">
      <div className="wrap-anywhere">
        <p className="font-medium">
          #{gift.id} · {name}
        </p>
        <p className="text-muted dark:text-bodydark">
          {memberName} · {pointsCost.toLocaleString('vi-VN')} điểm
        </p>
        {shipping ? (
          <p>
            {[
              shipping.recipientName,
              shipping.phone,
              [shipping.address, shipping.ward, shipping.district, shipping.city].filter(Boolean).join(', '),
              shipping.note,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
      </div>
      {gift.status === 'requested' ? (
        <FulfillForm gift={gift} onChanged={onChanged} />
      ) : (
        <p className="text-muted dark:text-bodydark">Chờ khách gửi địa chỉ nhận quà.</p>
      )}
    </li>
  );
};
