import { earnedPoints } from '@mu/domain';
import { Button, DetailPage, formatDate, FormPageSection, Icon, Money, StatusBadge, useToast } from '@mu/ui';
import { useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import {
  CLAIM_LABELS,
  relatedClaims,
  claimPath,
  type Claim,
  REASON_MAX,
  reasonError,
  REFERENCE_MAX,
  referenceError,
} from '../utils/loyalty';

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const [detail, overview] = await Promise.all([
    shopApi.GET('/api/v1/admin/loyalty/claims/{claimId}', { params: { path: { claimId: Number(params.claimId) } } }),
    shopApi.GET('/api/v1/admin/loyalty'),
  ]);
  const claim = bodyOf(detail);
  const queue = bodyOf(overview);
  const matches = relatedClaims(queue).get(claim.id);
  return {
    claim,
    orders: queue.recordedPurchases.filter((row) => row.claimId === claim.id).map((row) => row.orderId),
    history: queue.claims.filter((item) => item.id !== claim.id && item.userId === claim.userId),
    matches: [...(matches ?? [])],
  };
};

const STATUSES = {
  checking: { label: CLAIM_LABELS.checking, look: 'warning' },
  needs_evidence: { label: CLAIM_LABELS.needs_evidence, look: 'warning' },
  cancelled: { label: CLAIM_LABELS.cancelled, look: 'cancelled' },
  submitted: { label: 'Chờ xác minh', look: 'warning' },
  approved: { label: 'Đã duyệt', look: 'settled' },
  rejected: { label: 'Đã từ chối', look: 'cancelled' },
} as const;
const DECISIONS = [
  { value: 'checking', label: 'Bắt đầu kiểm tra' },
  { value: 'needs_evidence', label: 'Yêu cầu bổ sung bằng chứng' },
  { value: 'approved', label: 'Duyệt và cộng điểm' },
  { value: 'rejected', label: 'Từ chối' },
] as const;

const ReviewForm = ({ claim, onReviewed }: { readonly claim: Claim; readonly onReviewed: () => Promise<void> }) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const isCorrecting = claim.status === 'approved';
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]['value'] | ''>(
    claim.status === 'needs_evidence' ? 'rejected' : 'approved',
  );
  const [recognizedVnd, setRecognizedVnd] = useState<number | null>(claim.recognizedVnd ?? claim.claimedVnd);
  const [reference, setReference] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const isApproved = decision === 'approved';
  const label = isCorrecting
    ? 'Điều chỉnh điểm'
    : decision === 'rejected'
      ? 'Từ chối giao dịch'
      : DECISIONS.find((option) => option.value === decision)?.label;
  const amountError = recognizedVnd || (isCorrecting && recognizedVnd === 0) ? undefined : 'Nhập giá trị đã xác minh.';

  const request = () => {
    if (reasonError(reason)) return null;
    if (!decision) return null;
    if (decision !== 'approved') return { decision, reason: reason.trim() } as const;
    if (isCorrecting) {
      if (!isVerified || recognizedVnd === null) return null;
      return {
        decision: 'corrected',
        recognizedVnd,
        reason: reason.trim(),
        transactionVerified: true,
        requestKey: headersFor({ id: claim.id, recognizedVnd, reason })['idempotency-key'],
      } as const;
    }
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
      notify({ tone: 'success', title: 'Đã cập nhật yêu cầu.' });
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
      {!isCorrecting && (
        <SelectField
          label="Quyết định"
          options={DECISIONS.filter(
            (option) =>
              option.value !== claim.status && (claim.status !== 'needs_evidence' || option.value === 'rejected'),
          )}
          value={decision}
          onValueChange={setDecision}
        />
      )}
      {isApproved ? (
        <>
          <MoneyField
            label="Giá trị đã xác minh"
            hint={
              isCorrecting
                ? 'Nhập 0 để thu hồi toàn bộ.'
                : 'Chỉ tính tiền hàng đã trả, trừ giảm giá và tiền hoàn. Không tính phí giao hàng, đơn hủy, cọc chưa hoàn tất hoặc thu mua.'
            }
            isRequired
            valueVnd={recognizedVnd}
            error={isChecked ? amountError : undefined}
            onValueVndChange={setRecognizedVnd}
          />
          <p>
            {earnedPoints(recognizedVnd ?? 0)} điểm {isCorrecting ? `(hiện tại ${claim.awardedPoints ?? 0} điểm)` : ''}
          </p>
          {!isCorrecting && (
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
          )}
          <ConfirmField
            label="Tôi đã xác minh giao dịch đã hoàn tất và kiểm tra trùng điểm."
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
        {label}
      </Button>
    </form>
  );
};

/** A purchase from before the shop recorded them: a member asks points for it. */
export const Page = () => {
  const { claim, orders, history, matches } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { customer, evidence } = claim;
  const status = STATUSES[claim.status];

  return (
    <DetailPage
      key={`${claim.id}-${claim.reviewedAt}`}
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
          {claim.status === 'needs_evidence' && <p>Đang chờ khách bổ sung bằng chứng. {claim.reviewReason}</p>}
          {!['rejected', 'cancelled', 'approved'].includes(claim.status) ? (
            <ReviewForm claim={claim} onReviewed={revalidate} />
          ) : (
            <div className="space-y-1 text-sm wrap-anywhere">
              {claim.recognizedVnd === null ? null : (
                <p>
                  Giá trị đã xác minh: <Money amountVnd={claim.recognizedVnd} size="sm" /> · {claim.verifiedReference}
                </p>
              )}
              <p>{claim.reviewReason}</p>
              {claim.status === 'approved' && (
                <details>
                  <summary>Điều chỉnh hoặc thu hồi</summary>
                  <ReviewForm claim={claim} onReviewed={revalidate} />
                </details>
              )}
            </div>
          )}
        </FormPageSection>
      }
    >
      <FormPageSection title="Giao dịch">
        {orders.map((id) =>
          id === null ? (
            <Alert key="payment">Shop đã ghi nhận mã giao dịch này.</Alert>
          ) : (
            <Alert key={id}>
              Đã có đơn trên website{' '}
              <Link className="underline" to={`/orders?q=MU${id}`}>
                MU{id}
              </Link>
              .
            </Alert>
          ),
        )}
        {matches.length > 0 && (
          <Alert>
            Trùng mã hoặc bằng chứng với{' '}
            {matches.map((id) => (
              <Link className="underline" key={id} to={claimPath(id)}>
                {' '}
                #{id}{' '}
              </Link>
            ))}
            . Hãy đối chiếu trước khi duyệt.
          </Alert>
        )}
        {claim.member && (
          <p>
            Hạng {claim.member.tier} · {claim.member.available} điểm khả dụng · {claim.member.lifetime} điểm xét hạng
          </p>
        )}
        <p className="wrap-anywhere">
          {[claim.productName, claim.quantity ? `× ${claim.quantity}` : null, claim.channel]
            .filter(Boolean)
            .join(' · ')}{' '}
          · Dự kiến {earnedPoints(claim.claimedVnd)} điểm
        </p>
        {claim.transferCode && <p>Mã chuyển khoản {claim.transferCode}</p>}
        {claim.trackingCode && <p>Mã vận đơn {claim.trackingCode}</p>}
        {history.length > 0 && (
          <details>
            <summary>Yêu cầu khác của khách ({history.length})</summary>
            {history.map((item) => (
              <Link className="block underline" key={item.id} to={claimPath(item.id)}>
                #{item.id} · {item.productName ?? item.orderCode} · {CLAIM_LABELS[item.status]}
              </Link>
            ))}
          </details>
        )}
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
            <dd className="font-medium wrap-anywhere">
              {claim.orderCode ??
                (claim.transactionReference.startsWith('FILE:') ? 'Không có' : claim.transactionReference)}
            </dd>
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
        <ul className="flex flex-wrap gap-2" aria-label="Bằng chứng">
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
