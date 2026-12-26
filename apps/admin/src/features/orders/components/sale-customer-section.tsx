import { Button, FormPageSection } from '@mu/ui';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { CustomerPicker } from './customer-picker';
import type { ISaleDraft, SaleErrors } from '../utils/direct-sale';
import { CHANNEL_LABELS } from '../utils/order';

const NAME_MAX = 150;
const PHONE_MAX = 15;
const TEXT_MAX = 500;
const CHANNELS = (['COUNTER', 'ASSISTED'] as const).map((value) => ({ value, label: CHANNEL_LABELS[value] }));

interface ISaleCustomerSectionProps {
  readonly draft: ISaleDraft;
  readonly errors: SaleErrors;
  readonly onChange: (change: Partial<ISaleDraft>) => void;
}

/** Who buys, and how the goods reach them. */
export const SaleCustomerSection = ({ draft, errors, onChange }: ISaleCustomerSectionProps) => {
  const { customer, fulfillment } = draft;
  const isDelivery = fulfillment === 'DELIVERY';

  return (
    <FormPageSection title="Khách hàng và giao nhận" className="p-4 sm:p-5">
      {customer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-ivory-line px-3.5 py-2.5 text-sm dark:border-strokedark">
          <p className="min-w-0 wrap-anywhere">
            <span className="block font-medium">{customer.name}</span>
            {customer.email}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange({ customer: null, recipientName: '', phone: '' });
            }}
          >
            Đổi sang khách lẻ
          </Button>
        </div>
      ) : (
        <CustomerPicker
          hint="Theo số điện thoại, email hoặc tên. Bỏ qua để bán cho khách lẻ."
          onPick={(match) => {
            onChange({ customer: match, recipientName: match.name, phone: match.phone ?? '' });
          }}
        />
      )}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <TextField
          label={isDelivery ? 'Tên người nhận' : 'Tên khách'}
          isRequired={isDelivery}
          autoComplete="off"
          maxLength={NAME_MAX}
          value={draft.recipientName}
          error={errors.recipientName}
          onValueChange={(recipientName) => {
            onChange({ recipientName });
          }}
        />
        <TextField
          label="Số điện thoại"
          isRequired={isDelivery}
          type="tel"
          autoComplete="off"
          maxLength={PHONE_MAX}
          value={draft.phone}
          error={errors.phone}
          onValueChange={(phone) => {
            onChange({ phone });
          }}
        />
        <SelectField
          label="Nguồn đơn"
          options={CHANNELS}
          value={draft.channel}
          onValueChange={(channel) => {
            if (channel) onChange({ channel });
          }}
        />
        <SelectField
          label="Giao nhận"
          options={[
            { value: 'HANDOVER', label: 'Bàn giao ngay tại cửa hàng' },
            { value: 'DELIVERY', label: 'Giao hàng' },
          ]}
          value={fulfillment}
          onValueChange={(next) => {
            // Goods leave the counter only when they are paid.
            if (next) onChange({ fulfillment: next, ...(draft.payment === 'UNPAID' && { payment: 'CASH' }) });
          }}
        />
        {isDelivery ? (
          <>
            <TextField
              label="Địa chỉ giao hàng"
              isRequired
              autoComplete="off"
              maxLength={TEXT_MAX}
              value={draft.address}
              error={errors.address}
              onValueChange={(address) => {
                onChange({ address });
              }}
            />
            <TextField
              label="Tỉnh / thành phố"
              isRequired
              autoComplete="off"
              maxLength={NAME_MAX}
              value={draft.city}
              error={errors.city}
              onValueChange={(city) => {
                onChange({ city });
              }}
            />
          </>
        ) : null}
      </div>
      {isDelivery ? (
        <p className="text-sm text-muted dark:text-bodydark">
          Đơn ở bước chờ xử lý và chưa có vận đơn. Việc giao và tiền thu khi giao được ghi trong trang của đơn.
        </p>
      ) : null}
      <TextAreaField
        label="Ghi chú đơn hàng"
        rows={2}
        maxLength={TEXT_MAX}
        value={draft.note}
        onValueChange={(note) => {
          onChange({ note });
        }}
      />
    </FormPageSection>
  );
};
