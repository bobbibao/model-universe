import { Button, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, SelectField, TextAreaField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import type { Listing } from '../utils/partner';
import { type ListingModerationBody, moderateListing } from '../utils/partner-writes';

type ModerationAction = ListingModerationBody['action'];

const ACTION_LABELS: Readonly<Record<ModerationAction, string>> = {
  approve: 'Duyệt tin đăng',
  reject: 'Từ chối và yêu cầu sửa',
  publish: 'Đăng bán trên cửa hàng',
  hide: 'Ẩn tin đăng khỏi cửa hàng',
};

const ACTIONS_OF: Partial<Readonly<Record<Listing['status'], readonly ModerationAction[]>>> = {
  review: ['approve', 'reject', 'hide'],
  approved: ['publish', 'hide'],
};

interface IListingModerationSectionProps {
  readonly listing: Listing;
  /** The shop has the seller's guarantee for this listing. */
  readonly isGuaranteeHeld: boolean;
  readonly onChanged: () => Promise<void>;
}

export const ListingModerationSection = ({ listing, isGuaranteeHeld, onChanged }: IListingModerationSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const actions = ACTIONS_OF[listing.status] ?? ['hide'];
  const [action, setAction] = useState<ModerationAction | ''>('');
  const isGuaranteeMissing = action === 'publish' && !isGuaranteeHeld;
  const [isPhotosChecked, setIsPhotosChecked] = useState(false);
  const [isDescriptionChecked, setIsDescriptionChecked] = useState(false);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  if (listing.status === 'hidden') {
    return (
      <FormPageSection title="Kiểm duyệt tin đăng">
        <p className="text-sm text-muted dark:text-bodydark">Tin đăng này đã được ẩn khỏi cửa hàng.</p>
      </FormPageSection>
    );
  }

  const buildBody = (): ListingModerationBody | null => {
    const trimmedReason = reason.trim();
    if (action === '' || trimmedReason === '') return null;
    if (action === 'approve') {
      if (!isPhotosChecked || !isDescriptionChecked) return null;
      return {
        action,
        expectedVersion: listing.version,
        reason: trimmedReason,
        actualPhotosVerified: true,
        descriptionVerified: true,
      };
    }
    return { action, expectedVersion: listing.version, reason: trimmedReason };
  };

  const submit = async (): Promise<void> => {
    setIsChecked(true);
    const body = buildBody();
    if (!body) return;
    const { isDone } = await write(async () => {
      await moderateListing(listing.id, body);
      await onChanged();
    });
    if (!isDone) return;
    notify({ tone: 'success', title: 'Đã cập nhật trạng thái kiểm duyệt tin đăng.' });
  };

  return (
    <FormPageSection title="Kiểm duyệt tin đăng">
      <form
        noValidate
        className="space-y-4"
        aria-label="Biểu mẫu kiểm duyệt tin đăng"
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
        {action === 'approve' ? (
          <div className="space-y-3">
            <ConfirmField
              label="Tôi đã kiểm tra ảnh thật sản phẩm do đối tác tải lên."
              isChecked={isPhotosChecked}
              hasError={isChecked && !isPhotosChecked}
              onChange={setIsPhotosChecked}
            />
            <ConfirmField
              label="Tôi đã kiểm tra mô tả, tình trạng và phụ kiện khớp với ảnh."
              isChecked={isDescriptionChecked}
              hasError={isChecked && !isDescriptionChecked}
              onChange={setIsDescriptionChecked}
            />
          </div>
        ) : null}
        {action === 'publish' ? (
          <p className="text-sm text-muted dark:text-bodydark">
            {isGuaranteeHeld
              ? 'Khách sẽ thấy sản phẩm trên cửa hàng và nhắn shop để đặt. Giỏ hàng chưa nhận thanh toán hàng của đối tác.'
              : 'Chưa đăng bán được: shop chưa ghi nhận tiền đảm bảo của tin này ở mục Tiền đảm bảo.'}
          </p>
        ) : null}
        <TextAreaField
          label="Lý do / Ghi chú"
          isRequired
          rows={3}
          maxLength={1000}
          value={reason}
          error={isChecked && reason.trim() === '' ? 'Vui lòng nhập lý do.' : undefined}
          onValueChange={setReason}
        />
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy} disabled={isGuaranteeMissing}>
          Lưu kiểm duyệt
        </Button>
      </form>
    </FormPageSection>
  );
};
