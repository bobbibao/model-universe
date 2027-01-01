import { MEMBER_TIERS } from '@mu/domain';
import { Button, Checkbox, Modal, useToast } from '@mu/ui';
import { type ReactNode, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { DateTimeField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { tierText } from '../../pricing/utils/price';
import { type CouponRow, saveCoupon } from '../utils/coupon';
import {
  type CouponErrors,
  couponErrorsOf,
  draftOf,
  type ICouponDraft,
  newDraft,
  randomCode,
  termsOf,
} from '../utils/coupon-draft';

const KINDS = [
  { value: 'standard', label: 'Mã thường' },
  { value: 'member_template', label: 'Mẫu mã thành viên (cấp cho mọi thành viên)' },
] as const;
const BENEFITS = [
  { value: 'discount', label: 'Giảm tiền hàng' },
  { value: 'freeship', label: 'Miễn phí vận chuyển' },
] as const;
const CARTS = [
  { value: 'any', label: 'Mọi giỏ hàng' },
  { value: 'single', label: 'Đơn một sản phẩm' },
  { value: 'basket', label: 'Giỏ từ hai sản phẩm' },
] as const;
const TIERS = MEMBER_TIERS.flatMap(({ name }) => (name === 'MEMBER' ? [] : [{ value: name, label: tierText(name) }]));
const TEXT_MAX = 255;
const DESCRIPTION_MAX = 5000;
const COUNT_DIGITS = 9;

const digits = (text: string): string => text.replaceAll(/\D/g, '').slice(0, COUNT_DIGITS);

interface IGroupProps {
  readonly title: string;
  readonly children: ReactNode;
}

const Group = ({ title, children }: IGroupProps) => (
  <fieldset className="grid min-w-0 items-start gap-4 border-t border-ivory-line pt-4 sm:grid-cols-2 dark:border-strokedark">
    <legend className="float-left mb-1 text-sm font-semibold sm:col-span-2">{title}</legend>
    {children}
  </fieldset>
);

interface ISectionProps {
  readonly draft: ICouponDraft;
  readonly errors: CouponErrors;
  readonly onChange: (change: Partial<ICouponDraft>) => void;
}

const NameFields = ({ draft, errors, onChange }: ISectionProps) => {
  const [prefix, setPrefix] = useState('');
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <TextField
        label="Mã"
        isRequired
        autoComplete="off"
        maxLength={30}
        value={draft.code}
        error={errors.code}
        onValueChange={(code) => {
          onChange({ code: code.toUpperCase().trim() });
        }}
      />
      <div className="flex items-end gap-2">
        <TextField
          label="Tiền tố của mã ngẫu nhiên"
          className="min-w-0 flex-1"
          autoComplete="off"
          maxLength={20}
          value={prefix}
          onValueChange={setPrefix}
        />
        <Button
          variant="secondary"
          onClick={() => {
            onChange({ code: randomCode(prefix) });
          }}
        >
          Tạo mã
        </Button>
      </div>
      <TextField
        label="Tiêu đề"
        className="sm:col-span-2"
        isRequired
        maxLength={TEXT_MAX}
        value={draft.title}
        error={errors.title}
        onValueChange={(title) => {
          onChange({ title });
        }}
      />
      <TextAreaField
        label="Mô tả"
        className="sm:col-span-2"
        rows={2}
        maxLength={DESCRIPTION_MAX}
        value={draft.description}
        onValueChange={(description) => {
          onChange({ description });
        }}
      />
    </div>
  );
};

const BenefitFields = ({ draft, errors, onChange }: ISectionProps) => (
  <Group title="Ưu đãi">
    <SelectField
      label="Loại ưu đãi"
      options={BENEFITS}
      value={draft.benefitType}
      onValueChange={(benefitType) => {
        if (benefitType) onChange({ benefitType });
      }}
    />
    {draft.benefitType === 'freeship' ? (
      <MoneyField
        label="Giảm phí vận chuyển tối đa"
        isRequired
        valueVnd={draft.maxShippingVnd}
        error={errors.maxShippingVnd}
        onValueVndChange={(maxShippingVnd) => {
          onChange({ maxShippingVnd });
        }}
      />
    ) : (
      <>
        <TextField
          label="Giảm giá (%)"
          isRequired
          inputMode="numeric"
          value={draft.percent}
          error={errors.percent}
          onValueChange={(percent) => {
            onChange({ percent: digits(percent) });
          }}
        />
        <MoneyField
          label="Giảm tối đa"
          hint="Để trống nếu không có mức trần."
          valueVnd={draft.maxDiscountVnd}
          onValueVndChange={(maxDiscountVnd) => {
            onChange({ maxDiscountVnd });
          }}
        />
      </>
    )}
    <MoneyField
      label="Tiền hàng tối thiểu"
      hint="Để trống nếu không yêu cầu."
      valueVnd={draft.minOrderVnd}
      onValueVndChange={(minOrderVnd) => {
        onChange({ minOrderVnd });
      }}
    />
    <Checkbox
      className="sm:col-span-2"
      label="Bảo vệ lợi nhuận: chỉ giảm từ 8 đến 25% và giữ phần lớn lợi nhuận chuẩn"
      checked={draft.isProfitGuarded || draft.kind === 'member_template'}
      disabled={draft.kind === 'member_template'}
      onCheckedChange={(checked) => {
        onChange({ isProfitGuarded: checked === true });
      }}
    />
  </Group>
);

const AudienceFields = ({ draft, errors, onChange }: ISectionProps) => {
  const isTemplate = draft.kind === 'member_template';
  return (
    <Group title="Ai dùng được">
      <SelectField
        label="Loại mã"
        options={KINDS}
        value={draft.kind}
        onValueChange={(kind) => {
          if (kind) onChange({ kind });
        }}
      />
      <SelectField
        label="Hạng tối thiểu"
        options={TIERS}
        emptyLabel="Mọi khách hàng"
        value={draft.minTier}
        onValueChange={(minTier) => {
          onChange({ minTier });
        }}
      />
      {isTemplate ? null : (
        <>
          <Checkbox
            className="sm:col-span-2"
            label="Hiện trong ví mã ưu đãi của khách"
            checked={draft.isPublic}
            onCheckedChange={(checked) => {
              onChange({ isPublic: checked === true });
            }}
          />
          <Checkbox
            className="sm:col-span-2"
            label="Mã săn: khách phải lưu vào ví từ giờ bắt đầu"
            checked={draft.isClaimRequired}
            onCheckedChange={(checked) => {
              onChange({ isClaimRequired: checked === true });
            }}
          />
          {draft.isClaimRequired ? (
            <TextField
              label="Số lượt lưu tối đa"
              hint="Để trống nếu không giới hạn."
              inputMode="numeric"
              value={draft.claimLimit}
              error={errors.claimLimit}
              onValueChange={(claimLimit) => {
                onChange({ claimLimit: digits(claimLimit) });
              }}
            />
          ) : null}
        </>
      )}
    </Group>
  );
};

const GoodsFields = ({ draft, onChange }: ISectionProps) => (
  <Group title="Hàng áp dụng">
    <SelectField
      label="Loại giỏ hàng"
      className="sm:col-span-2"
      options={CARTS}
      value={draft.cartType}
      onValueChange={(cartType) => {
        if (cartType) onChange({ cartType });
      }}
    />
    <TextAreaField
      label="SKU áp dụng"
      hint="Cách nhau bằng dấu phẩy. Để trống là mọi sản phẩm."
      rows={2}
      value={draft.eligibleSkus}
      onValueChange={(eligibleSkus) => {
        onChange({ eligibleSkus });
      }}
    />
    <TextAreaField
      label="SKU loại trừ"
      rows={2}
      value={draft.excludedSkus}
      onValueChange={(excludedSkus) => {
        onChange({ excludedSkus });
      }}
    />
  </Group>
);

const LimitFields = ({ draft, errors, onChange }: ISectionProps) => (
  <Group title="Thời gian và giới hạn">
    <DateTimeField
      label="Bắt đầu"
      isRequired
      value={draft.from}
      error={errors.from}
      onValueChange={(from) => {
        onChange({ from });
      }}
    />
    <DateTimeField
      label="Kết thúc"
      isRequired
      value={draft.to}
      error={errors.to}
      onValueChange={(to) => {
        onChange({ to });
      }}
    />
    <TextField
      label="Số lượt dùng tối đa"
      hint="Để trống nếu không giới hạn."
      inputMode="numeric"
      value={draft.usageLimit}
      error={errors.usageLimit}
      onValueChange={(usageLimit) => {
        onChange({ usageLimit: digits(usageLimit) });
      }}
    />
    <MoneyField
      label="Ngân sách"
      hint="Để trống nếu không giới hạn."
      valueVnd={draft.budgetVnd}
      onValueVndChange={(budgetVnd) => {
        onChange({ budgetVnd });
      }}
    />
    <Checkbox
      className="sm:col-span-2"
      label="Đang áp dụng"
      checked={draft.isActive}
      onCheckedChange={(checked) => {
        onChange({ isActive: checked === true });
      }}
    />
  </Group>
);

interface ICouponFormProps {
  /** Left out for a new code. */
  readonly coupon?: CouponRow | undefined;
  /** What a new code starts with. */
  readonly start?: Partial<ICouponDraft> | undefined;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

/** Every term of one code. Saving replaces all of them. */
export const CouponForm = ({ coupon, start, onClose, onSaved }: ICouponFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState(() => (coupon ? draftOf(coupon) : { ...newDraft(new Date()), ...start }));
  const [isChecked, setIsChecked] = useState(false);
  const errors = couponErrorsOf(draft);
  const section = {
    draft,
    errors: isChecked ? errors : {},
    onChange: (change: Partial<ICouponDraft>) => {
      setDraft((current) => ({ ...current, ...change }));
    },
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (Object.values(errors).some(Boolean)) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      await saveCoupon(coupon?.id, termsOf(draft, coupon));
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu mã ${draft.code}.` });
      onClose();
    });
  };

  return (
    <Modal
      isOpen
      size="lg"
      title={coupon ? `Sửa mã ${coupon.code}` : 'Thêm mã ưu đãi'}
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
    >
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <NameFields {...section} />
        <BenefitFields {...section} />
        <AudienceFields {...section} />
        <GoodsFields {...section} />
        <LimitFields {...section} />
        {isChecked && Object.values(errors).some(Boolean) ? <Alert>Hãy sửa các ô còn báo lỗi.</Alert> : null}
        {problem ? <Alert>{problem}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isBusy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" isLoading={isBusy}>
            Lưu mã
          </Button>
        </div>
      </form>
    </Modal>
  );
};
