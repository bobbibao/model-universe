import { Button, Checkbox, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { MoneyField, SelectField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import {
  changed,
  draftOf,
  type IPrizeDraft,
  LABEL_MAX,
  newDraft,
  prizeErrorsOf,
  type RANGES,
  termsOf,
} from '../utils/prize-draft';
import { chanceOf, KIND_LABELS, type PrizeKind, savePrize, shareText, type WheelPrize } from '../utils/wheel';

const KINDS = (Object.keys(KIND_LABELS) as PrizeKind[]).map((value) => ({ value, label: KIND_LABELS[value] }));

interface IPrizeFormProps {
  /** Left out for a new one. */
  readonly prize?: WheelPrize | undefined;
  /** Every prize, for the chance of this one. */
  readonly prizes: readonly WheelPrize[];
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

export const PrizeForm = ({ prize, prizes, onClose, onSaved }: IPrizeFormProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [draft, setDraft] = useState(() => (prize ? draftOf(prize) : newDraft()));
  const [isChecked, setIsChecked] = useState(false);
  const found = prizeErrorsOf(draft);
  const errors: Partial<typeof found> = isChecked ? found : {};
  const change = (values: Partial<IPrizeDraft>): void => {
    setDraft((current) => changed(current, values));
  };

  const mine = { weight: draft.weight ?? 0, isActive: draft.isActive };
  const others = prizes.filter(({ id }) => id !== prize?.id);
  const chance = shareText(chanceOf(mine, [...others, mine]));

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (Object.values(found).some(Boolean)) return;
    const terms = termsOf(draft);
    await write(async () => {
      await savePrize(prize?.id, terms);
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu giải ${terms.label}.` });
      onClose();
    });
  };

  const numberField = (key: keyof typeof RANGES, label: string, hint?: string) => (
    <TextField
      label={label}
      hint={hint}
      isRequired
      inputMode="numeric"
      autoComplete="off"
      value={draft[key] === null ? '' : String(draft[key])}
      error={errors[key]}
      onValueChange={(text) => {
        const digits = text.replaceAll(/\D/g, '').slice(0, 5);
        change({ [key]: digits === '' ? null : Number(digits) });
      }}
    />
  );

  return (
    <Modal
      isOpen
      size="lg"
      title={prize ? `Sửa giải ${prize.label}` : 'Thêm giải thưởng'}
      description="Áp dụng cho các lượt quay từ lúc lưu. Quà khách đã trúng giữ nguyên."
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu giải
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <SelectField
          label="Loại giải"
          options={KINDS}
          value={draft.kind}
          onValueChange={(kind) => {
            if (kind) change({ kind });
          }}
        />
        <TextField
          label="Tên trên vòng quay"
          hint="Khách thấy tên này. Tên ngắn dễ đọc hơn."
          isRequired
          autoComplete="off"
          maxLength={LABEL_MAX}
          value={draft.label}
          error={errors.label}
          onValueChange={(label) => {
            change({ label });
          }}
        />
        {draft.kind === 'points' ? numberField('points', 'Số điểm') : null}
        {draft.kind === 'voucher' ? (
          <>
            {numberField('percent', 'Giảm giá (%)')}
            <MoneyField
              label="Giảm tối đa"
              isRequired
              valueVnd={draft.maxDiscountVnd}
              error={errors.maxDiscountVnd}
              onValueVndChange={(maxDiscountVnd) => {
                change({ maxDiscountVnd });
              }}
            />
          </>
        ) : null}
        {draft.kind === 'freeship' ? (
          <MoneyField
            label="Giảm phí vận chuyển tối đa"
            isRequired
            valueVnd={draft.maxShippingVnd}
            error={errors.maxShippingVnd}
            onValueVndChange={(maxShippingVnd) => {
              change({ maxShippingVnd });
            }}
          />
        ) : null}
        {draft.kind === 'voucher' || draft.kind === 'freeship' ? (
          <>
            <MoneyField
              label="Tiền hàng tối thiểu"
              hint="Để trống nếu không yêu cầu."
              valueVnd={draft.minOrderVnd}
              onValueVndChange={(minOrderVnd) => {
                change({ minOrderVnd });
              }}
            />
            {numberField('validDays', 'Dùng trong (ngày)')}
          </>
        ) : null}
        {numberField('weight', 'Số phần trên vòng quay', `Càng nhiều phần càng dễ trúng. Tỉ lệ trúng: ${chance}.`)}
        <Checkbox
          className="sm:col-span-2"
          label="Đang có trên vòng quay"
          checked={draft.isActive}
          onCheckedChange={(checked) => {
            change({ isActive: checked === true });
          }}
        />
        {problem ? (
          <div className="sm:col-span-2">
            <Alert>{problem}</Alert>
          </div>
        ) : null}
      </form>
    </Modal>
  );
};
