import { Button, formatDateTime, FormPageSection, Money, StatusBadge, useToast } from '@mu/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { type Guarantee, type Listing, type ListingGuarantees, TRANSFER_KIND_LABELS } from '../utils/partner';
import { recordGuaranteeTransfer } from '../utils/partner-writes';

const REFERENCE_PATTERN = /^[A-Za-z0-9:_.-]{8,128}$/;

interface ITransferFormProps {
  readonly listingId: number;
  readonly guarantee: Guarantee;
  readonly kind: 'receipt' | 'refund';
  /** Customers could see it, so a sale may still be open. */
  readonly wasOnSale?: boolean;
  readonly onChanged: () => Promise<void>;
}

const GuaranteeTransferForm = ({ listingId, guarantee, kind, wasOnSale = false, onChanged }: ITransferFormProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const initialAmount = kind === 'refund' ? guarantee.heldVnd : guarantee.terms.requiredVnd;
  const [amountVnd, setAmountVnd] = useState<number | null>(initialAmount);
  const [externalReference, setExternalReference] = useState('');
  const [reason, setReason] = useState('');
  const [isMoneyVerified, setIsMoneyVerified] = useState(false);
  const [isBankVerified, setIsBankVerified] = useState(false);
  const [isNothingOwed, setIsNothingOwed] = useState(false);
  const [isChecked, setIsChecked] = useState(false);

  const submit = async (): Promise<void> => {
    setIsChecked(true);
    const trimmedRef = externalReference.trim();
    const trimmedReason = reason.trim();
    if (amountVnd === null || amountVnd < 1) return;
    if (!REFERENCE_PATTERN.test(trimmedRef)) return;
    if (trimmedReason === '') return;
    if (!isMoneyVerified) return;
    if (kind === 'refund' && !isBankVerified) return;
    if (wasOnSale && !isNothingOwed) return;

    const body = {
      guaranteeId: guarantee.id,
      kind,
      amountVnd,
      externalReference: trimmedRef,
      reason: trimmedReason,
      moneyVerified: true as const,
      bankVerified: kind === 'refund',
      ...(wasOnSale && { obligationsSettled: true }),
    };

    const { isDone } = await write(async () => {
      await recordGuaranteeTransfer(listingId, body, headersFor(body));
      await onChanged();
    });
    if (!isDone) return;
    notify({
      tone: 'success',
      title: kind === 'refund' ? 'Đã ghi nhận hoàn tiền đảm bảo.' : 'Đã ghi nhận nhận tiền đảm bảo.',
    });
  };

  return (
    <form
      noValidate
      className="space-y-3 border-t border-ivory-line pt-3 dark:border-strokedark"
      aria-label={kind === 'refund' ? 'Ghi nhận hoàn tiền đảm bảo' : 'Ghi nhận nhận tiền đảm bảo'}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm font-medium">
        {kind === 'refund' ? 'Xác nhận đã hoàn tiền đảm bảo' : 'Xác nhận đã nhận tiền đảm bảo'}
      </p>
      {kind === 'refund' ? (
        <p className="text-xs text-muted dark:text-bodydark">
          Chỉ hoàn khoản chưa sử dụng cho các đơn còn nghĩa vụ và chuyển đúng về tài khoản đã xác minh trong điều khoản.
        </p>
      ) : null}
      <MoneyField
        label="Số tiền giao dịch"
        isRequired
        valueVnd={amountVnd}
        error={isChecked && (amountVnd === null || amountVnd < 1) ? 'Vui lòng nhập số tiền hợp lệ.' : undefined}
        onValueVndChange={setAmountVnd}
      />
      <TextField
        label="Mã giao dịch ngân hàng"
        isRequired
        autoComplete="off"
        maxLength={128}
        value={externalReference}
        error={
          isChecked && !REFERENCE_PATTERN.test(externalReference.trim())
            ? 'Mã giao dịch cần 8 đến 128 chữ, số hoặc các dấu : _ . -'
            : undefined
        }
        onValueChange={setExternalReference}
      />
      <TextAreaField
        label="Ghi chú đối chiếu"
        isRequired
        rows={2}
        maxLength={1000}
        value={reason}
        error={isChecked && reason.trim() === '' ? 'Vui lòng nhập ghi chú đối chiếu.' : undefined}
        onValueChange={setReason}
      />
      <ConfirmField
        label="Tôi đã đối chiếu khoản chuyển này trực tiếp trên sao kê ngân hàng của cửa hàng."
        isChecked={isMoneyVerified}
        hasError={isChecked && !isMoneyVerified}
        onChange={setIsMoneyVerified}
      />
      {kind === 'refund' ? (
        <ConfirmField
          label="Tôi xác nhận đã chuyển đúng về tài khoản ngân hàng ghi trong điều khoản tiền đảm bảo."
          isChecked={isBankVerified}
          hasError={isChecked && !isBankVerified}
          onChange={setIsBankVerified}
        />
      ) : null}
      {wasOnSale ? (
        <ConfirmField
          label="Tin này từng được đăng bán. Tôi xác nhận không còn đơn, trả hàng hay khiếu nại nào chưa xong."
          isChecked={isNothingOwed}
          hasError={isChecked && !isNothingOwed}
          onChange={setIsNothingOwed}
        />
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        {kind === 'refund' ? 'Ghi nhận hoàn tiền' : 'Ghi nhận đã nhận tiền'}
      </Button>
    </form>
  );
};

interface IGuaranteeSectionProps {
  readonly listing: Listing;
  readonly detail: ListingGuarantees;
  readonly onChanged: () => Promise<void>;
}

export const GuaranteeSection = ({ listing, detail, onChanged }: IGuaranteeSectionProps) => (
  <FormPageSection title="Tiền đảm bảo">
    {detail.isPolicyRequired ? (
      <div className="rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm">
        <p>Chưa có chính sách tiền đảm bảo được duyệt để áp dụng cho tin đăng này.</p>
        <Link to="/commerce/policies" className="mt-1 inline-block font-medium underline">
          Mở Chính sách nghiệp vụ
        </Link>
      </div>
    ) : null}

    {detail.quote ? (
      <dl className="facts">
        <div>
          <dt className="text-muted dark:text-bodydark">Giá trị hàng dự kiến</dt>
          <dd className="font-medium">
            <Money amountVnd={detail.quote.productValueVnd} size="sm" />
          </dd>
        </div>
        <div>
          <dt className="text-muted dark:text-bodydark">Tiền đảm bảo cần có</dt>
          <dd className="font-medium">
            <Money amountVnd={detail.quote.requiredVnd} size="sm" />
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted dark:text-bodydark">Chính sách áp dụng</dt>
          <dd className="font-medium">Phiên bản #{detail.quote.policyVersion}</dd>
        </div>
      </dl>
    ) : null}

    {detail.guarantees.length === 0 && !detail.quote && !detail.isPolicyRequired ? (
      <p className="text-sm text-muted dark:text-bodydark">Chưa có hồ sơ tiền đảm bảo nào cho tin đăng này.</p>
    ) : null}

    {detail.guarantees.map((guarantee) => {
      const hasRefund = guarantee.transfers.some(({ kind }) => kind === 'refund');
      const hasReceipt = guarantee.transfers.length > 0;
      const canRecordReceipt = !guarantee.isCancelled && !hasRefund && !hasReceipt;
      const canRecordRefund = !guarantee.isCancelled && !hasRefund && hasReceipt && listing.status === 'hidden';
      const shouldHideBeforeRefund = !guarantee.isCancelled && !hasRefund && hasReceipt && listing.status !== 'hidden';

      return (
        <div
          key={guarantee.id}
          className="space-y-3 border-t border-ivory-line pt-4 first:border-0 first:pt-0 dark:border-strokedark"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              Hồ sơ #{guarantee.id} · Phiên bản tin {guarantee.listingVersion}
            </p>
            {guarantee.isCancelled ? <StatusBadge status="cancelled" label="Đã hủy" /> : null}
          </div>

          <dl className="facts">
            <div>
              <dt className="text-muted dark:text-bodydark">Cần đóng</dt>
              <dd className="font-medium">
                <Money amountVnd={guarantee.terms.requiredVnd} size="sm" />
              </dd>
            </div>
            <div>
              <dt className="text-muted dark:text-bodydark">Đang giữ</dt>
              <dd className="font-medium">
                <Money amountVnd={guarantee.heldVnd} size="sm" />
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted dark:text-bodydark">Tài khoản hoàn nhận</dt>
              <dd className="font-medium wrap-anywhere">
                {guarantee.terms.bank.bankName} · {guarantee.terms.bank.bankAccount} ·{' '}
                {guarantee.terms.bank.accountHolder}
              </dd>
            </div>
          </dl>

          {detail.transfer?.guaranteeId === guarantee.id ? (
            <div className="rounded-2xl bg-mist-veil space-y-1 p-3 text-sm">
              <p className="font-medium">Đang chờ đối tác chuyển khoản</p>
              <p>
                Số tiền: <Money amountVnd={detail.transfer.amountVnd} size="sm" /> · Nội dung:{' '}
                <strong>{detail.transfer.memo}</strong>
              </p>
            </div>
          ) : null}

          {shouldHideBeforeRefund ? (
            <p className="text-xs text-muted dark:text-bodydark">
              Hãy ẩn tin đăng trước khi ghi nhận hoàn tiền đảm bảo.
            </p>
          ) : null}

          {canRecordReceipt ? (
            <GuaranteeTransferForm
              key={`${guarantee.id}-receipt`}
              listingId={listing.id}
              guarantee={guarantee}
              kind="receipt"
              onChanged={onChanged}
            />
          ) : null}

          {canRecordRefund ? (
            <GuaranteeTransferForm
              key={`${guarantee.id}-refund`}
              listingId={listing.id}
              guarantee={guarantee}
              kind="refund"
              wasOnSale={listing.events.some(({ action }) => action === 'published')}
              onChanged={onChanged}
            />
          ) : null}

          {guarantee.transfers.length > 0 ? (
            <ul className="tiles text-sm">
              {guarantee.transfers.map((transfer) => (
                <li key={transfer.id} className="space-y-0.5 py-2.5 first:pt-0 last:pb-0">
                  <p className="font-medium">
                    {TRANSFER_KIND_LABELS[transfer.kind]} · <Money amountVnd={transfer.amountVnd} size="sm" />
                  </p>
                  <p className="text-xs wrap-anywhere text-muted dark:text-bodydark">
                    {formatDateTime(transfer.createdAt)} · {transfer.externalReference}
                  </p>
                  <p className="text-xs wrap-anywhere text-muted dark:text-bodydark">{transfer.reason}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      );
    })}
  </FormPageSection>
);
