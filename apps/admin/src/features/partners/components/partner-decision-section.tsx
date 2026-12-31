import { Button, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { completeValues, type IWholeFieldSpec, WholeFields } from '../../../components/forms/whole-fields';
import { useWrite } from '../../../hooks/use-write';
import type { Partner } from '../utils/partner';
import { decidePartner, type PartnerDecisionBody } from '../utils/partner-writes';

type DecisionAction = PartnerDecisionBody['action'];

const ACTION_LABELS: Readonly<Record<DecisionAction, string>> = {
  verify: 'Xác minh và cấp hạn mức',
  request_changes: 'Yêu cầu bổ sung hồ sơ',
  reject: 'Từ chối hồ sơ',
  restrict: 'Hạn chế quyền bán và hạn mức',
  restore: 'Khôi phục quyền bán và hạn mức',
  suspend: 'Tạm ngưng đối tác',
  close: 'Đóng tài khoản đối tác',
  verify_bank_change: 'Duyệt tài khoản nhận tiền mới',
  reject_bank_change: 'Từ chối đổi tài khoản nhận tiền',
};

const MAX_LISTING_VALUE_VND = 2_147_483_647;

const LIMIT_FIELD: readonly IWholeFieldSpec<'maxListings'>[] = [
  { key: 'maxListings', label: 'Số tin tối đa', min: 1, max: 1000 },
];

const availableActionsOf = ({ pendingBankChange, status }: Partner): readonly DecisionAction[] => {
  if (pendingBankChange) return ['verify_bank_change', 'reject_bank_change'];
  if (status === 'submitted') return ['verify', 'request_changes', 'reject', 'close'];
  if (status === 'verified') return ['restrict', 'suspend'];
  if (status === 'restricted') return ['restore', 'suspend'];
  if (status === 'suspended') return ['restore'];
  if (status === 'changes_requested' || status === 'rejected') return ['close'];
  return [];
};

const needsLimits = (action: DecisionAction | ''): action is 'verify' | 'restrict' | 'restore' =>
  action === 'verify' || action === 'restrict' || action === 'restore';

const listingValueError = (valueVnd: number | null): string | undefined => {
  if (valueVnd === null || valueVnd < 1) return 'Vui lòng nhập giá trị lớn hơn 0.';
  if (valueVnd > MAX_LISTING_VALUE_VND) return 'Giá trị tối đa mỗi tin không vượt quá 2.147.483.647 đ.';
  return undefined;
};

interface IPartnerDecisionSectionProps {
  readonly partner: Partner;
  readonly onChanged: () => Promise<void>;
}

export const PartnerDecisionSection = ({ partner, onChanged }: IPartnerDecisionSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const actions = availableActionsOf(partner);
  const [action, setAction] = useState<DecisionAction | ''>('');
  const [maxListings, setMaxListings] = useState<number | null>(partner.maxListings);
  const [maxListingValueVnd, setMaxListingValueVnd] = useState<number | null>(partner.maxListingValueVnd);
  const [isIdentityChecked, setIsIdentityChecked] = useState(false);
  const [isBankChecked, setIsBankChecked] = useState(false);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  if (actions.length === 0) {
    return (
      <FormPageSection title="Quyết định hồ sơ">
        <p className="text-sm text-muted dark:text-bodydark">Hồ sơ này đã đóng nên không còn thao tác nào.</p>
      </FormPageSection>
    );
  }

  const buildBody = (): PartnerDecisionBody | null => {
    const trimmedReason = reason.trim();
    if (action === '' || trimmedReason === '') return null;
    const expectedVersion = partner.version;

    if (action === 'verify') {
      const limits = completeValues(LIMIT_FIELD, { maxListings });
      if (!limits || maxListingValueVnd === null || listingValueError(maxListingValueVnd)) return null;
      if (!isIdentityChecked || !isBankChecked) return null;
      return {
        action,
        expectedVersion,
        reason: trimmedReason,
        maxListings: limits.maxListings,
        maxListingValueVnd,
        identityVerified: true,
        bankVerified: true,
      };
    }

    if (action === 'restrict' || action === 'restore') {
      const limits = completeValues(LIMIT_FIELD, { maxListings });
      if (!limits || maxListingValueVnd === null || listingValueError(maxListingValueVnd)) return null;
      return {
        action,
        expectedVersion,
        reason: trimmedReason,
        maxListings: limits.maxListings,
        maxListingValueVnd,
      };
    }

    if (action === 'verify_bank_change') {
      if (!isBankChecked) return null;
      return { action, expectedVersion, reason: trimmedReason, bankVerified: true };
    }

    return { action, expectedVersion, reason: trimmedReason };
  };

  const submit = async (): Promise<void> => {
    setIsChecked(true);
    const body = buildBody();
    if (!body) return;
    const { isDone } = await write(async () => {
      await decidePartner(partner.id, body);
      await onChanged();
    });
    if (!isDone) return;
    notify({ tone: 'success', title: 'Đã lưu quyết định hồ sơ đối tác.' });
  };

  return (
    <FormPageSection title="Quyết định hồ sơ">
      <form
        noValidate
        className="space-y-4"
        aria-label="Biểu mẫu xử lý hồ sơ đối tác"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Thao tác"
          isRequired
          placeholder="Chọn thao tác"
          value={action}
          error={isChecked && action === '' ? 'Vui lòng chọn thao tác.' : undefined}
          options={actions.map((value) => ({ value, label: ACTION_LABELS[value] }))}
          onValueChange={(next) => {
            setAction(next);
            setIsChecked(false);
            clearProblem();
          }}
        />
        {needsLimits(action) ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <WholeFields
              fields={LIMIT_FIELD}
              values={{ maxListings }}
              isChecked={isChecked}
              onChange={(_, value) => {
                setMaxListings(value);
              }}
            />
            <MoneyField
              label="Giá trị tối đa mỗi tin"
              isRequired
              valueVnd={maxListingValueVnd}
              error={isChecked ? listingValueError(maxListingValueVnd) : undefined}
              onValueVndChange={setMaxListingValueVnd}
            />
          </div>
        ) : null}
        {action === 'verify' ? (
          <ConfirmField
            label="Tôi đã kiểm tra giấy tờ định danh khớp với tên pháp lý của đối tác."
            isChecked={isIdentityChecked}
            hasError={isChecked && !isIdentityChecked}
            onChange={setIsIdentityChecked}
          />
        ) : null}
        {action === 'verify' || action === 'verify_bank_change' ? (
          <ConfirmField
            label={
              action === 'verify_bank_change'
                ? 'Tôi đã đối chiếu chứng từ tài khoản nhận tiền mới khớp với chủ tài khoản.'
                : 'Tôi đã kiểm tra tài khoản ngân hàng nhận tiền khớp với chủ hồ sơ.'
            }
            isChecked={isBankChecked}
            hasError={isChecked && !isBankChecked}
            onChange={setIsBankChecked}
          />
        ) : null}
        <TextAreaField
          label="Lý do / Ghi chú quyết định"
          isRequired
          rows={3}
          maxLength={1000}
          value={reason}
          error={isChecked && reason.trim() === '' ? 'Vui lòng nhập lý do quyết định.' : undefined}
          onValueChange={setReason}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Lưu quyết định
        </Button>
      </form>
    </FormPageSection>
  );
};
