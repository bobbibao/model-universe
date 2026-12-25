import { Button, DetailPage, formatDate, FormPageSection, Icon, Money, StatusBadge, useToast } from '@mu/ui';
import { useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { type Claim, REASON_MAX, reasonError, REFERENCE_MAX, referenceError } from '../utils/loyalty';

export const loader = async ({ params }: LoaderFunctionArgs): Promise<Claim> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/loyalty/claims/{claimId}', {
      params: { path: { claimId: Number(params.claimId) } },
    }),
  );

const STATUSES = {
  submitted: { label: 'Chờ xác minh', look: 'warning' },
  approved: { label: 'Đã duyệt', look: 'settled' },
  rejected: { label: 'Đã từ chối', look: 'cancelled' },
} as const;
const DECISIONS = [
  { value: 'approved', label: 'Duyệt và cộng điểm' },
  { value: 'rejected', label: 'Từ chối' },
] as const;

const ReviewForm = ({ claim, onReviewed }: { readonly claim: Claim; readonly onReviewed: () => Promise<void> }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]['value'] | ''>('approved');
  const [recognizedVnd, setRecognizedVnd] = useState<number | null>(claim.claimedVnd);
  const [reference, setReference] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const isApproved = decision === 'approved';
  const amountError = recognizedVnd ? undefined : 'Nhập giá trị đã xác minh.';

  const request = () => {
    if (reasonError(reason)) return null;
    if (!isApproved) return { decision: 'rejected', reason: reason.trim() } as const;
    if (!recognizedVnd || referenceError(reference) || !isVerified) return null;
    const verified = { recognizedVnd, verifiedReference: reference.trim(), transactionVerified: true } as const;
    return { decision: 'approved', reason: reason.trim(), ...verified } as const;
  };

  const review = async (): Promise<void> => {
    setIsChecked(true);
    const body = request();
    if (!body) return;
    await write(async () => {
      const params = { path: { claimId: claim.id } };
      bodyOf(await shopApi.POST('/api/v1/admin/loyalty/claims/{claimId}/review', { params, body }));
      await onReviewed();
      notify({ tone: 'success', title: isApproved ? 'Đã duyệt và cộng điểm.' : 'Đã từ chối giao dịch.' });
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void review();
      }}
    >
      <SelectField label="Quyết định" options={DECISIONS} value={decision} onValueChange={setDecision} />
      {isApproved ? (
        <>
          <MoneyField
            label="Giá trị đã xác minh"
            hint="Điểm được tính trên số tiền này."
            isRequired
            valueVnd={recognizedVnd}
            error={isChecked ? amountError : undefined}
            onValueVndChange={setRecognizedVnd}
          />
          <TextField
            label="Mã giao dịch đã đối chiếu"
            hint="Một mã chỉ được cộng điểm một lần."
            isRequired
            autoComplete="off"
            maxLength={REFERENCE_MAX}
            value={reference}
            error={isChecked ? referenceError(reference) : undefined}
            onValueChange={setReference}
          />
          <ConfirmField
            label="Tôi đã xác minh giao dịch gốc và kiểm tra trùng điểm."
            isChecked={isVerified}
            hasError={isChecked && !isVerified}
            onChange={setIsVerified}
          />
        </>
      ) : null}
      <TextAreaField
        label="Lý do"
        hint="Khách đọc được lý do này."
        isRequired
        rows={3}
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked ? reasonError(reason) : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" variant={isApproved ? 'primary' : 'danger'} isLoading={isBusy}>
        {isApproved ? 'Duyệt và cộng điểm' : 'Từ chối giao dịch'}
      </Button>
    </form>
  );
};

/** A purchase from before the shop recorded them: a member asks points for it. */
export const Page = () => {
  const claim = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { customer, evidence } = claim;
  const status = STATUSES[claim.status];

  return (
    <DetailPage
      key={claim.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/loyalty">
            <Icon name="chevron-left" size={16} />
            Thành viên
          </Link>
        </Button>
      }
      title={`Giao dịch cũ #${claim.id}`}
      subtitle={`Gửi ngày ${formatDate(claim.createdAt)}`}
      status={<StatusBadge status={status.look} label={status.label} />}
      asideAriaLabel="Quyết định"
      aside={
        <FormPageSection title="Quyết định">
          {claim.status === 'submitted' ? (
            <ReviewForm claim={claim} onReviewed={revalidate} />
          ) : (
            <div className="space-y-1 text-sm wrap-anywhere">
              {claim.recognizedVnd === null ? null : (
                <p>
                  Giá trị đã xác minh: <Money amountVnd={claim.recognizedVnd} size="sm" /> · {claim.verifiedReference}
                </p>
              )}
              <p>{claim.reviewReason}</p>
            </div>
          )}
        </FormPageSection>
      }
    >
      <FormPageSection title="Giao dịch">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted dark:text-bodydark">Khách</dt>
            <dd className="font-medium wrap-anywhere">
              <Link to={`/customers/${claim.userId}`} className="underline">
                {customer?.name ?? `Tài khoản #${claim.userId}`}
              </Link>
              <span className="block font-normal">
                {[customer?.phone, customer?.email].filter(Boolean).join(' · ')}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Mã giao dịch khách ghi</dt>
            <dd className="font-medium wrap-anywhere">{claim.transactionReference}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Ngày giao dịch</dt>
            <dd className="font-medium">{formatDate(claim.transactionDate)}</dd>
          </div>
          <div>
            <dt className="text-muted dark:text-bodydark">Giá trị khách đề nghị</dt>
            <dd className="font-medium">
              <Money amountVnd={claim.claimedVnd} size="sm" />
            </dd>
          </div>
        </dl>
        {claim.note ? <p className="text-sm wrap-anywhere">Khách viết: {claim.note}</p> : null}
        <ul className="flex flex-wrap gap-2" aria-label="Ảnh bằng chứng">
          {evidence.map(({ id, originalName }) => (
            <li key={id} className="max-w-full">
              <a
                href={`/api/v1/files/${id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-line-strong px-3 text-sm hover:bg-fill dark:border-form-strokedark dark:hover:bg-meta-4"
              >
                <span className="min-w-0 truncate">{originalName}</span>
                <Icon name="external-link" size={14} className="shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </FormPageSection>
    </DetailPage>
  );
};
