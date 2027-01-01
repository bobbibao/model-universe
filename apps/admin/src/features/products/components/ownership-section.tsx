import { Button, Checkbox, formatDateTime, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { assertDone } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import type { Product } from '../utils/product';

const MIN_REFERENCE_LENGTH = 8;
const MAX_REFERENCE_LENGTH = 1000;

interface IOwnershipSectionProps {
  readonly product: Product;
  readonly canVerify: boolean;
  readonly onChanged: () => Promise<void>;
}

/** Customers can only put money down for goods whose ownership somebody checked. */
export const OwnershipSection = ({ product, canVerify, onChanged }: IOwnershipSectionProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [reference, setReference] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const { id, ownershipVerifiedAt, ownershipReference } = product;

  const save = async (): Promise<void> => {
    await write(async () => {
      assertDone(
        await shopApi.POST('/api/v1/admin/products/{productId}/ownership', {
          params: { path: { productId: id } },
          body: { ownershipVerified: true, reference: reference.trim() },
        }),
      );
      await onChanged();
      notify({ tone: 'success', title: 'Đã mở nhận cọc giữ hàng cho sản phẩm này.' });
    });
  };

  return (
    <FormPageSection
      title="Nhận cọc giữ hàng"
      description="Khách chỉ đặt cọc được món đã kiểm tra nguồn hàng và quyền bán. Hàng còn cầm cố hoặc đang tranh chấp thì không mở."
    >
      {ownershipVerifiedAt ? (
        <p className="text-sm">
          Đã xác minh lúc {formatDateTime(ownershipVerifiedAt)}
          {ownershipReference ? ` · ${ownershipReference}` : ''}
        </p>
      ) : canVerify ? (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField
            label="Căn cứ nguồn hàng hoặc hồ sơ quyền sở hữu"
            isRequired
            hint={`Ít nhất ${MIN_REFERENCE_LENGTH} ký tự.`}
            maxLength={MAX_REFERENCE_LENGTH}
            value={reference}
            onValueChange={setReference}
          />
          <Checkbox
            label="Đã kiểm tra quyền sở hữu hợp lệ để bán và giữ hàng"
            checked={isVerified}
            onCheckedChange={(checked) => {
              setIsVerified(checked === true);
            }}
          />
          {problem ? <Alert>{problem}</Alert> : null}
          <Button
            type="submit"
            className="self-start"
            isLoading={isBusy}
            disabled={!isVerified || reference.trim().length < MIN_REFERENCE_LENGTH}
          >
            Lưu xác minh
          </Button>
        </form>
      ) : (
        <p className="text-sm">Chưa mở.</p>
      )}
    </FormPageSection>
  );
};
